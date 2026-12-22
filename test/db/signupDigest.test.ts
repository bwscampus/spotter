import { randomUUID } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import pg from "pg";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

// The daily "who signed up" email against a real Postgres (0060): who it lists and how they signed up,
// sent once however many ticks, and tried again after a refused send. Every name and address is made up.

const ownerUrl = process.env.MIGRATION_DATABASE_URL;
if (!ownerUrl) throw new Error("Set MIGRATION_DATABASE_URL to the owner of a migrated database (CI's db job does).");

const email = vi.hoisted(() => ({ sendSignupDigest: vi.fn() }));
vi.mock("@/lib/server/email", () => email);

const DIR = new URL("../../db/migrations/", import.meta.url);
const FILES = readdirSync(DIR)
  .filter((file) => file.endsWith(".sql"))
  .sort();
const name = `spotter_signups_${randomUUID().replace(/-/g, "").slice(0, 12)}`;
const ENV = { DAILY_SIGNUPS_TO: "reader@example.com", APP_URL: "https://thestatcast.com", RESEND_API_KEY: "made-up" };
let admin: pg.Client;
let db: pg.Client;
let digest: typeof import("@/lib/server/signupDigest");
let repo: typeof import("@/lib/server/repo/signups");

async function account(createdAt: string, userName: string | null): Promise<string> {
  const {
    rows: [{ id }],
  } = await db.query("insert into users (email, name, approved, email_verified, created_at) values ($1, $2, true, true, $3) returning id", [
    `signup-${randomUUID().slice(0, 8)}@example.com`,
    userName,
    createdAt,
  ]);
  return id;
}

beforeAll(async () => {
  admin = new pg.Client({ connectionString: ownerUrl });
  await admin.connect();
  await admin.query(`create database ${name}`);
  const url = new URL(ownerUrl);
  url.pathname = `/${name}`;
  db = new pg.Client({ connectionString: url.toString() });
  await db.connect();
  for (const file of FILES) {
    await db.query("begin");
    await db.query(readFileSync(new URL(file, DIR), "utf8"));
    await db.query("commit");
  }
  vi.stubEnv("DATABASE_URL", url.toString());
  vi.spyOn(console, "info").mockImplementation(() => {});
  digest = await import("@/lib/server/signupDigest");
  repo = await import("@/lib/server/repo/signups");
}, 120_000);

afterAll(async () => {
  await (await import("@/lib/server/db")).getPool().end();
  await db?.end();
  await admin?.query(`drop database if exists ${name} with (force)`);
  await admin?.end();
});

describe("who the email lists", () => {
  it("takes the Pacific day only, oldest first, with how each signed up", async () => {
    await account("2026-12-10T07:59:59Z", "The day before");
    const google = await account("2026-12-10T20:00:00Z", "Linked Google");
    const event = await account("2026-12-10T21:00:00Z", "Said by the event");
    await account("2026-12-10T08:00:00Z", null);
    await account("2026-12-11T08:00:00Z", "The day after");
    for (const id of [google, event]) {
      await db.query("insert into auth_accounts (id, account_id, provider_id, user_id) values (gen_random_uuid(), $1, 'google', $2)", [randomUUID(), id]);
    }
    await db.query(
      "insert into app_events (owner_id, name, env, app_version, session_id, props) values ($1, 'signup_completed', 'preview', 'x', gen_random_uuid(), '{\"method\":\"email\"}')",
      [event],
    );
    const got = await repo.signupsBetween(new Date("2026-12-10T08:00:00Z"), new Date("2026-12-11T08:00:00Z"));
    expect(got.map((s) => [s.name, s.method])).toEqual([
      [null, "email"],
      ["Linked Google", "google"],
      ["Said by the event", "email"],
    ]);
  });
});

describe("once a day", () => {
  const now = new Date("2026-12-14T14:00:00Z");

  it("tries again the next hour after a refused send, then never sends that day twice", async () => {
    email.sendSignupDigest.mockResolvedValueOnce(false).mockResolvedValue(true);
    vi.spyOn(console, "error").mockImplementation(() => {});
    await digest.sendDueSignupDigest(now, ENV);
    expect((await db.query("select 1 from daily_digests")).rowCount).toBe(0);
    await digest.sendDueSignupDigest(new Date("2026-12-14T15:00:00Z"), ENV);
    await digest.sendDueSignupDigest(new Date("2026-12-14T16:00:00Z"), ENV);
    expect(email.sendSignupDigest).toHaveBeenCalledTimes(2);
    const { rows } = await db.query("select day::text, kind, sent_at from daily_digests");
    expect(rows).toEqual([{ day: "2026-12-13", kind: "signups", sent_at: expect.any(Date) }]);
  });

  it("lets one of two ticks at the same moment win, and takes over a claim left behind for an hour", async () => {
    const both = await Promise.all([repo.claimDigest("2026-12-20"), repo.claimDigest("2026-12-20")]);
    expect(both.filter(Boolean)).toHaveLength(1);
    await db.query("update daily_digests set claimed_at = now() - interval '2 hours' where day = '2026-12-20'");
    expect(await repo.claimDigest("2026-12-20")).toBe(true);
  });
});
