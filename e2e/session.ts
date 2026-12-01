import { createHash, randomBytes, randomUUID } from "node:crypto";
import type { BrowserContext } from "@playwright/test";
import pg from "pg";
import { sslFor } from "@/scripts/ssl.mjs";

// =============================================================================
// A signed-in test account, made straight in the database (sign-up would send
// an email). Every account here is invented and is deleted by remove().
//
// An admin can only be made by the database owner: a trigger refuses it from
// the app's own role. So this connects with MIGRATION_DATABASE_URL (the owner)
// when it is set, as in CI, and with DATABASE_URL otherwise.
// =============================================================================

const SESSION_COOKIE = "__Host-spotter_session";

export interface TestAccount {
  userId: string;
  /** Puts this account's session cookie in a browser context. */
  signIn: (context: BrowserContext, baseURL: string) => Promise<void>;
  /** Deletes the account and everything it owns. */
  remove: () => Promise<void>;
}

/** Makes the user row, makes it an admin if asked, and gives it a session. Returns the id and the cookie's value. */
async function createRows(db: pg.Client, options: { admin?: boolean; name?: string }, made: { userId: string }): Promise<string> {
  const run = randomUUID();
  const user = await db.query<{ id: string }>(
    `insert into users (google_sub, email, name, approved, email_verified_at, onboarded_at)
     values ($1, $2, $3, true, now(), now()) returning id`,
    [`e2e-${run}`, `e2e-${run}@example.test`, options.name ?? "E2E Tester"],
  );
  made.userId = user.rows[0].id;

  if (options.admin) {
    // A superuser counts as a member of every role, the app's included, so the
    // admin guard would refuse even the owner here. Step around the trigger for
    // this one statement: a test database only, and only the owner can do it.
    await db.query("begin");
    await db.query("set local session_replication_role = replica");
    await db.query("update users set is_admin = true where id = $1", [made.userId]);
    await db.query("commit");
  }

  const token = randomBytes(32).toString("base64url");
  await db.query("insert into sessions (token_hash, user_id, expires_at) values ($1, $2, now() + interval '1 hour')", [
    createHash("sha256").update(token).digest("hex"),
    made.userId,
  ]);
  return token;
}

export async function makeAccount(options: { admin?: boolean; name?: string } = {}): Promise<TestAccount> {
  const url = process.env.MIGRATION_DATABASE_URL?.trim() || process.env.DATABASE_URL!;
  const db = new pg.Client({ connectionString: url, ssl: sslFor(url) });
  await db.connect();

  // Filled in as soon as the row exists, so a later failure can still delete it.
  const made = { userId: "" };
  let token: string;
  try {
    token = await createRows(db, options, made);
  } catch (error) {
    // Leave nothing behind: undo a half-made admin change, delete the account, hang up.
    await db.query("rollback").catch(() => {});
    if (made.userId) await db.query("delete from users where id = $1", [made.userId]).catch(() => {});
    await db.end().catch(() => {});
    throw error;
  }

  return {
    userId: made.userId,
    // Chromium refuses a Secure cookie set by URL on http://localhost, and takes it by domain and path.
    signIn: (context, baseURL) =>
      context.addCookies([{ name: SESSION_COOKIE, value: token, domain: new URL(baseURL).hostname, path: "/", secure: true, httpOnly: true, sameSite: "Lax" }]),
    remove: async () => {
      await db.query("delete from users where id = $1", [made.userId]);
      await db.end();
    },
  };
}
