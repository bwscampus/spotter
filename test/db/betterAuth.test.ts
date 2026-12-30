import { randomUUID } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import pg from "pg";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

// Sign-in (Dec 1) against a real Postgres: migration 0039 on accounts made the
// old way, then Better Auth's emailed link end to end. A throwaway database is
// made from every migration as the owner (MIGRATION_DATABASE_URL, which CI
// sets) and dropped afterwards. Google itself can't be driven here: its rule
// (an email joins an account only when Google verified it) is Better Auth's
// default with Google not trusted, set in lib/server/betterAuth.ts.

const ownerUrl = process.env.MIGRATION_DATABASE_URL;
if (!ownerUrl) throw new Error("Set MIGRATION_DATABASE_URL to the owner of a migrated database (CI's db job does).");

const sent: { kind: "sign-in" | "continue"; to: string; url: string }[] = [];
vi.mock("@/lib/server/email", () => ({
  sendSignInLink: async (to: string, url: string) => {
    sent.push({ kind: "sign-in", to, url });
  },
  sendContinueLink: async (to: string, url: string) => {
    sent.push({ kind: "continue", to, url });
  },
}));

const CHROME = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/141.0.0.0 Safari/537.36";
const SAFARI = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.1 Safari/605.1.15";
const IPHONE = "Mozilla/5.0 (iPhone; CPU iPhone OS 26_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.1 Mobile/15E148 Safari/604.1";

const DIR = new URL("../../db/migrations/", import.meta.url);
const FILES = readdirSync(DIR)
  .filter((file) => file.endsWith(".sql"))
  .sort();
const BETTER_AUTH = FILES.find((file) => file.startsWith("0039_"))!;
const name = `spotter_auth_${randomUUID().replace(/-/g, "").slice(0, 12)}`;
const ORIGIN = "http://localhost:3000";
let admin: pg.Client;
let db: pg.Client;
let googleUserId: string;
let auth: Awaited<typeof import("@/lib/server/betterAuth")>;
let readSession: Awaited<typeof import("@/lib/server/auth")>["readSession"];

const run = async (file: string) => {
  await db.query("begin");
  await db.query(readFileSync(new URL(file, DIR), "utf8"));
  await db.query("commit");
};

beforeAll(async () => {
  admin = new pg.Client({ connectionString: ownerUrl });
  await admin.connect();
  await admin.query(`create database ${name}`);
  const url = new URL(ownerUrl);
  url.pathname = `/${name}`;
  db = new pg.Client({ connectionString: url.toString() });
  await db.connect();
  for (const file of FILES.filter((f) => f < BETTER_AUTH)) await run(file);

  // Accounts as the old build made them: one through Google (mixed-case email), one password-only.
  ({
    rows: [{ id: googleUserId }],
  } = await db.query(
    `insert into users (google_sub, email, name, email_verified_at) values ('google-sub-1', 'Dana.Reyes@Example.com', 'Dana Reyes', now()) returning id`,
  ));
  await db.query(`insert into users (email, password_hash) values ('pat@example.com', 'scrypt$1$1$1$salt$key')`);

  for (const file of FILES.filter((f) => f >= BETTER_AUTH)) await run(file);

  vi.stubEnv("DATABASE_URL", url.toString());
  vi.stubEnv("APP_URL", ORIGIN);
  vi.stubEnv("BETTER_AUTH_SECRET", "test-secret-".padEnd(48, "x"));
  auth = await import("@/lib/server/betterAuth");
  ({ readSession } = await import("@/lib/server/auth"));
}, 120_000);

afterAll(async () => {
  // Close the app's own pool first: dropping the database with force would cut
  // its idle connections, and the pool would report that as an uncaught error.
  await (await import("@/lib/server/db")).getPool().end();
  vi.unstubAllEnvs();
  await db?.end();
  if (admin) {
    await admin.query(`drop database if exists ${name} with (force)`);
    await admin.end();
  }
});

const headers = (userAgent = CHROME, cookie?: string) =>
  new Headers({ origin: ORIGIN, "content-type": "application/json", "user-agent": userAgent, ...(cookie ? { cookie } : {}) });

async function askForLink(email: string) {
  const before = sent.length;
  const answer = await auth.getAuth().api.signInMagicLink({ body: { email, callbackURL: "/teams" }, headers: headers() });
  expect(sent.length).toBe(before + 1);
  expect(sent[sent.length - 1].kind).toBe("sign-in");
  return { answer, url: new URL(sent[sent.length - 1].url) };
}

async function openLink(url: URL, userAgent = CHROME) {
  return auth.getAuth().api.magicLinkVerify({
    query: { token: url.searchParams.get("token")!, callbackURL: url.searchParams.get("callbackURL") ?? "/" },
    headers: headers(userAgent),
    asResponse: true,
  });
}

function sessionCookie(response: Response): string {
  const set = response.headers.getSetCookie().find((c) => c.includes("session_token="));
  expect(set).toBeDefined();
  return set!.split(";")[0];
}

describe("migration 0039 on accounts made the old way", () => {
  it("lowercases emails, keeps Google accounts by sub, and carries the confirmed flag", async () => {
    const { rows } = await db.query("select email, email_verified from users order by email");
    expect(rows).toEqual([
      { email: "dana.reyes@example.com", email_verified: true },
      { email: "pat@example.com", email_verified: false },
    ]);
    const { rows: accounts } = await db.query("select provider_id, account_id, user_id from auth_accounts");
    expect(accounts).toEqual([{ provider_id: "google", account_id: "google-sub-1", user_id: googleUserId }]);
  });

  it("lets an account exist with neither Google nor a password (an emailed-link account)", async () => {
    await db.query("insert into users (email, email_verified) values ('link.only@example.com', true)");
    const { rows } = await db.query("select email_verified_at is not null as stamped from users where email = 'link.only@example.com'");
    expect(rows[0].stamped).toBe(true);
  });
});

describe("signing in with an emailed link", () => {
  it("gives a known and an unknown address the same answer", async () => {
    const known = await askForLink("dana.reyes@example.com");
    const unknown = await askForLink(`nobody-${randomUUID()}@example.com`);
    expect(known.answer).toEqual({ status: true });
    expect(unknown.answer).toEqual(known.answer);
  });

  it("stores only the link token's hash, and puts no email in the link", async () => {
    const { url } = await askForLink("new.person@example.com");
    const token = url.searchParams.get("token")!;
    const { rows } = await db.query("select identifier, value from auth_verifications where identifier like 'magic-link:%'");
    expect(rows.length).toBeGreaterThan(0);
    for (const row of rows) expect(row.identifier).not.toContain(token);
    expect(url.toString()).not.toContain("new.person");
    expect(url.pathname).toBe("/api/auth/magic-link/verify");
  });

  it("makes a new account, signs it in, and sends it back to the page it came from", async () => {
    const { url } = await askForLink("Sam.Ortiz@Example.com");
    const response = await openLink(url);
    expect(response.status).toBe(302);
    expect(response.headers.get("location")).toBe(`${ORIGIN}/teams`);

    const user = await readSession(new Headers({ cookie: sessionCookie(response) }));
    expect(user).toMatchObject({ email: "sam.ortiz@example.com", emailVerified: true, approved: true, isAdmin: false });
    const { rows } = await db.query("select count(*)::int as n from auth_sessions where user_id = $1", [user!.id]);
    expect(rows[0].n).toBe(1);
  });

  it("works once: the same link a second time signs no one in", async () => {
    const { url } = await askForLink("once@example.com");
    expect((await openLink(url)).status).toBe(302);
    const again = await openLink(url);
    expect(again.status).toBe(302);
    expect(again.headers.get("location")).toContain("error=INVALID_TOKEN");
    expect(again.headers.getSetCookie().some((c) => c.includes("session_token=") && !c.includes("Max-Age=0"))).toBe(false);
  });

  it("signs an existing Google account into itself, whatever the case of the address", async () => {
    const { url } = await askForLink("DANA.REYES@example.com");
    const user = await readSession(new Headers({ cookie: sessionCookie(await openLink(url)) }));
    expect(user?.id).toBe(googleUserId);
  });

  it("lasts 7 days", async () => {
    const { url } = await askForLink("week@example.com");
    const user = await readSession(new Headers({ cookie: sessionCookie(await openLink(url)) }));
    const { rows } = await db.query("select extract(epoch from expires_at - created_at)::int as seconds from auth_sessions where user_id = $1", [user!.id]);
    expect(Math.abs(rows[0].seconds - auth.SESSION_DAYS * 86400)).toBeLessThan(60);
  });

  it("reads no session from a cookie it didn't sign", async () => {
    const { rows } = await db.query("select token from auth_sessions limit 1");
    expect(await readSession(new Headers({ cookie: `better-auth.session_token=${rows[0].token}` }))).toBeNull();
  });
});

describe("the browser check (Dec 2)", () => {
  it("lets an account made in Safari on a laptop in with no extra step, like Chrome and a phone (Jed, Dec 6)", async () => {
    for (const [email, ua, flagged] of [
      ["safari.user@example.com", SAFARI, false],
      ["chrome.user@example.com", CHROME, false],
      ["iphone.user@example.com", IPHONE, false],
    ] as const) {
      const { url } = await askForLink(email);
      await openLink(url, ua);
      const { rows } = await db.query("select mic_check_required from users where email = $1", [email]);
      expect(rows[0].mic_check_required, email).toBe(flagged);
    }
  });
});

describe("phone to laptop (Dec 2)", () => {
  async function phoneSession(email: string) {
    const { url } = await askForLink(email);
    return sessionCookie(await openLink(url, IPHONE));
  }
  const sendLaptopLink = (cookie: string, next = "/teams", again?: boolean) =>
    auth.getAuth().api.sendLaptopLink({ body: { next, again }, headers: headers(IPHONE, cookie) });
  const openLaptopLink = (token: string, userAgent = CHROME) =>
    auth.getAuth().api.openLaptopLink({ query: { token }, headers: headers(userAgent), asResponse: true });
  const lastContinue = () => new URL(sent.filter((m) => m.kind === "continue").at(-1)!.url);

  it("emails one link per phone session, however often the page asks", async () => {
    const cookie = await phoneSession("handoff.once@example.com");
    const before = sent.filter((m) => m.kind === "continue").length;
    expect(await sendLaptopLink(cookie)).toEqual({ status: true, sent: true });
    expect(await sendLaptopLink(cookie)).toEqual({ status: true, sent: false });
    const mine = sent.filter((m) => m.kind === "continue").slice(before);
    expect(mine).toHaveLength(1);
    expect(mine[0].to).toBe("handoff.once@example.com");
  });

  it("emails another when Home's Send to my laptop asks, at most one a minute (Jed, Dec 30)", async () => {
    const cookie = await phoneSession("handoff.again@example.com");
    expect(await sendLaptopLink(cookie)).toEqual({ status: true, sent: true });
    expect(await sendLaptopLink(cookie, "/home", true)).toEqual({ status: true, sent: true });
    expect(await sendLaptopLink(cookie, "/home", true)).toEqual({ status: true, sent: false });
  });

  it("sends one email when two asks arrive at the same moment (two tabs)", async (t) => {
    // PGlite (a laptop's test database) runs one query at a time for every
    // connection, so the second ask waiting on the first locks it up. Real
    // Postgres, which CI runs, makes the second wait and then answer "sent already".
    const { rows } = await db.query("select version() like '%Emscripten%' as pglite");
    if (rows[0].pglite) t.skip();
    const cookie = await phoneSession("handoff.race@example.com");
    const before = sent.filter((m) => m.kind === "continue").length;
    const answers = await Promise.all([sendLaptopLink(cookie), sendLaptopLink(cookie)]);
    expect(answers.map((a) => a.sent).sort()).toEqual([false, true]);
    expect(sent.filter((m) => m.kind === "continue").length).toBe(before + 1);
  }, 15_000);

  it("stores only the token's hash, and the page to open with it, not in the link", async () => {
    await sendLaptopLink(await phoneSession("handoff.hash@example.com"), "/games");
    const url = lastContinue();
    const token = url.searchParams.get("token")!;
    expect(url.pathname).toBe("/api/auth/laptop-handoff/verify");
    expect([...url.searchParams.keys()]).toEqual(["token"]);
    const { rows } = await db.query("select identifier from auth_verifications where identifier like 'laptop-handoff:%'");
    for (const row of rows) expect(row.identifier).not.toContain(token);
  });

  it("signs the laptop in with a session of its own, opens where they left off, and works once", async () => {
    const phone = await phoneSession("handoff.laptop@example.com");
    await sendLaptopLink(phone, "/games");
    const token = lastContinue().searchParams.get("token")!;

    const response = await openLaptopLink(token);
    expect(response.status).toBe(302);
    expect(response.headers.get("location")).toBe(`${ORIGIN}/games`);
    const laptop = sessionCookie(response);
    expect(laptop).not.toBe(phone);
    expect((await readSession(new Headers({ cookie: laptop })))?.email).toBe("handoff.laptop@example.com");
    expect((await readSession(new Headers({ cookie: phone })))?.email).toBe("handoff.laptop@example.com");

    const again = await openLaptopLink(token);
    expect(again.headers.get("location")).toBe(`${ORIGIN}/sign-in?failed=handoff`);
  });

  it("refuses a link past its 24 hours, and one nobody made", async () => {
    await sendLaptopLink(await phoneSession("handoff.late@example.com"));
    const token = lastContinue().searchParams.get("token")!;
    await db.query("update auth_verifications set expires_at = now() - interval '1 minute' where identifier like 'laptop-handoff:%'");
    expect((await openLaptopLink(token)).headers.get("location")).toBe(`${ORIGIN}/sign-in?failed=handoff`);
    expect((await openLaptopLink("not-a-real-token")).headers.get("location")).toBe(`${ORIGIN}/sign-in?failed=handoff`);
  });

  it("never sends the laptop off the site, whatever the page asked", async () => {
    await sendLaptopLink(await phoneSession("handoff.offsite@example.com"), "//evil.example/x");
    const response = await openLaptopLink(lastContinue().searchParams.get("token")!);
    expect(response.headers.get("location")).toBe(`${ORIGIN}/home`);
  });

  it("adds no extra step when the laptop link opens in Safari (Jed, Dec 6)", async () => {
    for (const [email, ua, flagged] of [
      ["handoff.safari@example.com", SAFARI, false],
      ["handoff.chrome@example.com", CHROME, false],
    ] as const) {
      await sendLaptopLink(await phoneSession(email));
      await openLaptopLink(lastContinue().searchParams.get("token")!, ua);
      const { rows } = await db.query("select mic_check_required from users where email = $1", [email]);
      expect(rows[0].mic_check_required, email).toBe(flagged);
    }
  });

  it("frees the session's one email when sending fails, so the next visit can ask again", async () => {
    const cookie = await phoneSession("handoff.retry@example.com");
    const email = await import("@/lib/server/email");
    const send = vi.spyOn(email, "sendContinueLink").mockRejectedValueOnce(new Error("Resend is down"));
    await expect(sendLaptopLink(cookie)).rejects.toThrow();
    expect(await sendLaptopLink(cookie)).toEqual({ status: true, sent: true });
    send.mockRestore();
  });
});
