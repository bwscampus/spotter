import { randomUUID } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import pg from "pg";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { CODE_COOKIE } from "@/lib/founding";

// Founding Announcer card codes (Jed, Dec 7) against a real Postgres: migration 0058, redeeming, the
// "first 12" places a card never uses, two people redeeming at once, and a code surviving a real
// emailed-link sign-up. A throwaway database is made from every migration as the owner
// (MIGRATION_DATABASE_URL) and dropped afterwards. The guards the app's own role meets are in
// scripts/check-app-role.mjs. Every address is made up.

const ownerUrl = process.env.MIGRATION_DATABASE_URL;
if (!ownerUrl) throw new Error("Set MIGRATION_DATABASE_URL to the owner of a migrated database (CI's db job does).");

const sent: { to: string; url: string }[] = [];
vi.mock("@/lib/server/email", () => ({
  sendSignInLink: async (to: string, url: string) => {
    sent.push({ to, url });
  },
  sendContinueLink: async () => {},
}));

const CHROME = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/141.0.0.0 Safari/537.36";
const ORIGIN = "http://localhost:3000";
const DIR = new URL("../../db/migrations/", import.meta.url);
const FILES = readdirSync(DIR)
  .filter((file) => file.endsWith(".sql"))
  .sort();
const MIGRATION = FILES.find((file) => file.startsWith("0058_"))!;
const REMOVE_MIGRATION = FILES.find((file) => file.startsWith("0059_"))!;
const REMOVED = [
  "SC-4595",
  "SC-7521",
  "SC-8435",
  "SC-7249",
  "SC-3687",
  "SC-8670",
  "SC-7125",
  "SC-6163",
  "SC-3037",
  "SC-4136",
  "SC-2013",
  "SC-6328",
  "SC-8796",
  "SC-5229",
  "SC-9604",
];
const name = `spotter_founding_${randomUUID().replace(/-/g, "").slice(0, 12)}`;
let admin: pg.Client;
let db: pg.Client;
let promo: typeof import("@/lib/server/repo/promo");
let auth: typeof import("@/lib/server/betterAuth");
let cookies: typeof import("@/lib/server/promoCookie");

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
  vi.stubEnv("APP_URL", ORIGIN);
  vi.stubEnv("BETTER_AUTH_SECRET", "test-secret-".padEnd(48, "x"));
  promo = await import("@/lib/server/repo/promo");
  auth = await import("@/lib/server/betterAuth");
  cookies = await import("@/lib/server/promoCookie");
}, 120_000);

afterAll(async () => {
  await (await import("@/lib/server/db")).getPool().end();
  vi.unstubAllEnvs();
  await db?.end();
  if (admin) {
    await admin.query(`drop database if exists ${name} with (force)`);
    await admin.end();
  }
});

let next = 9000;
/** A code of its own for one test, SC-90xx, dropped on a date unless told otherwise. */
async function newCode(dropped: string | null = "2026-12-04"): Promise<string> {
  const code = `SC-${next++}`;
  await db.query("insert into promo_codes (code, venue, dropped_on) values ($1, 'Ashford Glen High', $2)", [code, dropped]);
  return code;
}

async function newUser(label = "announcer"): Promise<string> {
  const {
    rows: [{ id }],
  } = await db.query("insert into users (email, name, approved, email_verified) values ($1, $2, true, true) returning id", [
    `${label}-${randomUUID().slice(0, 8)}@example.com`,
    label,
  ]);
  return id;
}

const flags = async (id: string) => (await db.query("select founding_announcer, free_forever from users where id = $1", [id])).rows[0];

describe("migration 0058", () => {
  it("leaves the 25 printed codes, unused and not yet dropped (0059 removed the other 15)", async () => {
    const { rows } = await db.query("select code, dropped_on, redeemed_at, redeemed_by from promo_codes order by code");
    expect(rows).toHaveLength(25);
    expect(rows.every((r) => r.dropped_on === null && r.redeemed_at === null && r.redeemed_by === null)).toBe(true);
    const codes = rows.map((r) => r.code);
    expect(codes).toContain("SC-2774");
    expect(codes).toContain("SC-6670");
    for (const gone of REMOVED) expect(codes).not.toContain(gone);
  });

  it("is safe to run twice", async () => {
    await db.query("begin");
    await db.query(readFileSync(new URL(MIGRATION, DIR), "utf8"));
    await db.query(readFileSync(new URL(REMOVE_MIGRATION, DIR), "utf8"));
    await db.query("commit");
    const { rows } = await db.query("select count(*)::int as n from promo_codes where code in ('SC-2774','SC-8603','SC-6670')");
    expect(rows[0].n).toBe(3);
    expect((await db.query("select count(*)::int as n from promo_codes")).rows[0].n).toBe(25);
  });

  it("0059 leaves a code that was already used alone, and removes it once unused", async () => {
    const user = await newUser("early");
    // 0058 again puts the 15 back; one of them is then used (the owner's connection skips the app-role guards).
    await db.query(readFileSync(new URL(MIGRATION, DIR), "utf8"));
    await db.query("update promo_codes set dropped_on = '2026-12-04', redeemed_by = $1, redeemed_at = now() where code = 'SC-4595'", [user]);
    await db.query(readFileSync(new URL(REMOVE_MIGRATION, DIR), "utf8"));
    const { rows } = await db.query("select code from promo_codes where code = any($1)", [REMOVED]);
    expect(rows).toEqual([{ code: "SC-4595" }]);
    expect((await db.query("select count(*)::int as n from promo_codes")).rows[0].n).toBe(26);
    await db.query("update promo_codes set redeemed_by = null, redeemed_at = null where code = 'SC-4595'");
    await db.query(readFileSync(new URL(REMOVE_MIGRATION, DIR), "utf8"));
    expect((await db.query("select count(*)::int as n from promo_codes")).rows[0].n).toBe(25);
  });

  it("refuses a code that isn't SC-####", async () => {
    await expect(db.query("insert into promo_codes (code) values ('sc-1234')")).rejects.toThrow();
    await expect(db.query("insert into promo_codes (code) values ('SC-12345')")).rejects.toThrow();
  });

  it("lets the new events be recorded, and a visitor record the two visitor ones", async () => {
    await db.query("insert into app_events (owner_id, name, env, app_version, session_id) values (null, 'join_viewed', 'preview', 'x', gen_random_uuid())");
    await db.query(
      "insert into app_events (owner_id, name, env, app_version, session_id, props) values (null, 'code_entered', 'preview', 'x', gen_random_uuid(), '{\"valid\":false}')",
    );
    await expect(
      db.query("insert into app_events (owner_id, name, env, app_version, session_id) values (null, 'code_redeemed', 'preview', 'x', gen_random_uuid())"),
    ).rejects.toThrow();
  });
});

describe("checking a code", () => {
  it("answers 'unknown' for a made-up code, and for a real one with no Date dropped (the same, so nobody can tell)", async () => {
    const undated = await newCode(null);
    expect(await promo.checkCode("SC-0000")).toBe("unknown");
    expect(await promo.checkCode(undated)).toBe("unknown");
  });

  it("is 'ok' once dropped, and 'used' after it is redeemed", async () => {
    const code = await newCode();
    expect(await promo.checkCode(code)).toBe("ok");
    expect(await promo.redeemCode(await newUser(), code)).toBe("ok");
    expect(await promo.checkCode(code)).toBe("used");
  });

  it("turns a code off again when its date is cleared, and on when it is set", async () => {
    const code = await newCode();
    expect(await promo.saveCodeField(code, "droppedOn", null)).toBe(true);
    expect(await promo.checkCode(code)).toBe("unknown");
    expect(await promo.saveCodeField(code, "droppedOn", "2026-12-05")).toBe(true);
    expect(await promo.checkCode(code)).toBe("ok");
    expect(await promo.saveCodeField("SC-0001", "venue", "nowhere")).toBe(false);
  });
});

describe("redeeming", () => {
  it("makes the account a Founding Announcer, free forever", async () => {
    const user = await newUser();
    expect(await flags(user)).toEqual({ founding_announcer: false, free_forever: false });
    expect(await promo.redeemCode(user, await newCode())).toBe("ok");
    expect(await flags(user)).toEqual({ founding_announcer: true, free_forever: true });
    expect((await promo.foundingOf(user)).founding).toBe(true);
    const { rows } = await db.query("select redeemed_by, redeemed_at from promo_codes where redeemed_by = $1", [user]);
    expect(rows).toHaveLength(1);
    expect(rows[0].redeemed_at).not.toBeNull();
  });

  it("refuses a used code and leaves the second account alone", async () => {
    const code = await newCode();
    const first = await newUser();
    const second = await newUser();
    expect(await promo.redeemCode(first, code)).toBe("ok");
    expect(await promo.redeemCode(second, code)).toBe("used");
    expect(await flags(second)).toEqual({ founding_announcer: false, free_forever: false });
  });

  it("refuses an undated code as 'unknown' and a made-up one too", async () => {
    const user = await newUser();
    expect(await promo.redeemCode(user, await newCode(null))).toBe("unknown");
    expect(await promo.redeemCode(user, "SC-0000")).toBe("unknown");
    expect(await flags(user)).toEqual({ founding_announcer: false, free_forever: false });
  });

  it("allows one code per account", async () => {
    const user = await newUser();
    const one = await newCode();
    const two = await newCode();
    expect(await promo.redeemCode(user, one)).toBe("ok");
    expect(await promo.redeemCode(user, two)).toBe("has_code");
    expect(await promo.checkCode(two)).toBe("ok");
  });

  it("never uses up one of the first 12 places", async () => {
    const place = async () => (await db.query("select last_value::int as last, is_called from free_forever_places")).rows[0];
    const before = await place();
    const user = await newUser();
    await promo.redeemCode(user, await newCode());
    // Finishing the first onboarding screen is what hands out a place (0055); a Founding Announcer skips it.
    await db.query("update users set onboarded_at = now() where id = $1", [user]);
    expect(await place()).toEqual(before);
    // An ordinary account right after still takes the place the card didn't.
    const plain = await newUser();
    await db.query("update users set onboarded_at = now() where id = $1", [plain]);
    expect(await place()).not.toEqual(before);
  });

  it("keeps a deleted account's code used", async () => {
    const code = await newCode();
    const user = await newUser();
    await promo.redeemCode(user, code);
    await db.query("delete from users where id = $1", [user]);
    expect(await promo.checkCode(code)).toBe("used");
  });

  it("lets only one of two people redeeming the same code at the same moment win", async (t) => {
    // PGlite (a laptop's test database) runs one query at a time for every connection, so two
    // overlapping transactions lock it up (DEV_NOTES). Real Postgres, as in CI, runs this.
    const { rows } = await db.query("select version() like '%Emscripten%' as pglite");
    if (rows[0].pglite) t.skip();
    for (let round = 0; round < 5; round++) {
      const code = await newCode();
      const people = await Promise.all([newUser(), newUser(), newUser(), newUser()]);
      const results = await Promise.all(people.map((id) => promo.redeemCode(id, code)));
      expect(results.filter((r) => r === "ok")).toHaveLength(1);
      expect(results.filter((r) => r === "used")).toHaveLength(3);
      const founders = await Promise.all(people.map(flags));
      expect(founders.filter((f) => f.founding_announcer)).toHaveLength(1);
    }
  });
});

describe("the code through a real emailed-link sign-up", () => {
  const headers = (cookie?: string) => new Headers({ origin: ORIGIN, "content-type": "application/json", "user-agent": CHROME, ...(cookie ? { cookie } : {}) });

  async function signUp(email: string, cookie?: string) {
    const before = sent.length;
    await auth.getAuth().api.signInMagicLink({ body: { email, callbackURL: "/home" }, headers: headers() });
    expect(sent.length).toBe(before + 1);
    const url = new URL(sent[sent.length - 1].url);
    // The link is opened later, in the same browser, with the saved cookie riding along.
    return auth.getAuth().api.magicLinkVerify({
      query: { token: url.searchParams.get("token")!, callbackURL: "/home" },
      headers: headers(cookie),
      asResponse: true,
    });
  }
  const cookieFor = (code: string) => `${CODE_COOKIE}=${encodeURIComponent(cookies.packCode(code))}`;
  const userFor = async (email: string) => (await db.query("select id, founding_announcer, free_forever from users where email = $1", [email])).rows[0];

  it("is used when the new account's session starts, and the cookie is cleared", async () => {
    const code = await newCode();
    const email = `new-${randomUUID().slice(0, 8)}@example.com`;
    const response = await signUp(email, cookieFor(code));
    const user = await userFor(email);
    expect(user).toMatchObject({ founding_announcer: true, free_forever: true });
    expect(await promo.checkCode(code)).toBe("used");
    const { rows } = await db.query("select redeemed_by from promo_codes where code = $1", [code]);
    expect(rows[0].redeemed_by).toBe(user.id);
    const cleared = response.headers.getSetCookie().find((c) => c.startsWith(`${CODE_COOKIE}=`));
    expect(cleared).toMatch(/Max-Age=0/i);
  });

  it("does nothing without the cookie, or with a forged one", async () => {
    const code = await newCode();
    const plain = `plain-${randomUUID().slice(0, 8)}@example.com`;
    await signUp(plain);
    expect(await userFor(plain)).toMatchObject({ founding_announcer: false });
    const forged = `forged-${randomUUID().slice(0, 8)}@example.com`;
    await signUp(forged, `${CODE_COOKIE}=${encodeURIComponent(`${code}.AAAA`)}`);
    expect(await userFor(forged)).toMatchObject({ founding_announcer: false });
    expect(await promo.checkCode(code)).toBe("ok");
  });

  it("never stops a sign-up when the code was used meanwhile", async () => {
    const code = await newCode();
    await promo.redeemCode(await newUser(), code);
    const email = `late-${randomUUID().slice(0, 8)}@example.com`;
    const response = await signUp(email, cookieFor(code));
    expect(response.status).toBeLessThan(400);
    expect(await userFor(email)).toMatchObject({ founding_announcer: false });
  });

  it("also covers someone who already has an account and signs in again", async () => {
    const email = `old-${randomUUID().slice(0, 8)}@example.com`;
    await signUp(email);
    expect(await userFor(email)).toMatchObject({ founding_announcer: false });
    const code = await newCode();
    await signUp(email, cookieFor(code));
    expect(await userFor(email)).toMatchObject({ founding_announcer: true });
  });
});
