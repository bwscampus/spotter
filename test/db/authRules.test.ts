import { randomUUID } from "node:crypto";
import { afterAll, describe, expect, it } from "vitest";

// The sign-in pause and sign-up source (build phase 4), against a real
// database: the SQL in lib/server/lockout.ts and the checks in migrations
// 0035 and 0036. Made-up addresses only.

if (!process.env.DATABASE_URL) throw new Error("Set DATABASE_URL to the app_rw_login role of a migrated database.");

import { getPool, query, queryOne } from "@/lib/server/db";
import { clearWrongTries, deleteOldLockouts, emailHash, lockedForSeconds, LOCKOUT_MINUTES, MAX_WRONG_TRIES, recordWrongTry } from "@/lib/server/lockout";

const address = () => `lock-${randomUUID()}@example.com`;
const made: string[] = [];

afterAll(async () => {
  for (const email of made) await clearWrongTries(email);
  await query("delete from users where email like 'source-%@example.com'");
  await getPool().end();
});

describe("the pause after wrong passwords (0036)", () => {
  it("counts down, pauses on the fifth, and says how long is left", async () => {
    const email = address();
    made.push(email);
    expect(await lockedForSeconds(email)).toBe(0);
    for (let left = MAX_WRONG_TRIES - 1; left >= 1; left--) {
      expect(await recordWrongTry(email)).toEqual({ triesLeft: left, lockedForSeconds: 0 });
    }
    const last = await recordWrongTry(email);
    expect(last.triesLeft).toBe(0);
    expect(last.lockedForSeconds).toBeGreaterThan(LOCKOUT_MINUTES * 60 - 5);
    expect(last.lockedForSeconds).toBeLessThanOrEqual(LOCKOUT_MINUTES * 60);
    expect(await lockedForSeconds(email)).toBeGreaterThan(0);
    // Another address is not paused by this one.
    expect(await lockedForSeconds(address())).toBe(0);
  });

  it("keeps the hash of the address, never the address, and one spelling per address", async () => {
    const email = address();
    made.push(email);
    await recordWrongTry(email.toUpperCase());
    await recordWrongTry(`  ${email} `);
    const rows = await query<{ email_hash: string; failures: number }>("select email_hash, failures from signin_lockouts where email_hash = $1", [emailHash(email)]);
    expect(rows).toEqual([{ email_hash: emailHash(email), failures: 2 }]);
    expect(rows[0].email_hash).toMatch(/^[0-9a-f]{64}$/);
    expect(rows[0].email_hash).not.toContain("@");
  });

  it("starts the count again after a quiet spell, and after the pause has run out", async () => {
    const email = address();
    made.push(email);
    for (let i = 0; i < MAX_WRONG_TRIES; i++) await recordWrongTry(email);
    // The pause ran out and the last wrong try is old: as if 16 minutes had passed.
    await query("update signin_lockouts set last_failed_at = now() - interval '16 minutes', locked_until = now() - interval '1 minute' where email_hash = $1", [emailHash(email)]);
    expect(await lockedForSeconds(email)).toBe(0);
    expect(await recordWrongTry(email)).toEqual({ triesLeft: MAX_WRONG_TRIES - 1, lockedForSeconds: 0 });
  });

  it("forgets an address that signs in, and the daily cleanup forgets old rows only", async () => {
    const fresh = address();
    const old = address();
    made.push(fresh, old);
    await recordWrongTry(fresh);
    await recordWrongTry(old);
    await query("update signin_lockouts set last_failed_at = now() - interval '3 days' where email_hash = $1", [emailHash(old)]);
    await deleteOldLockouts();
    expect(await queryOne("select 1 as there from signin_lockouts where email_hash = $1", [emailHash(old)])).toBeNull();
    expect(await queryOne("select 1 as there from signin_lockouts where email_hash = $1", [emailHash(fresh)])).not.toBeNull();
    await clearWrongTries(fresh);
    expect(await queryOne("select 1 as there from signin_lockouts where email_hash = $1", [emailHash(fresh)])).toBeNull();
  });

  it("refuses a key that is not a hash", async () => {
    await expect(query("insert into signin_lockouts (email_hash, failures) values ('coach@example.com', 1)")).rejects.toMatchObject({ code: "23514" });
  });
});

describe("where an account came from (0035)", () => {
  const insert = (source: string | null, utm: string | null = null) =>
    query<{ signup_source: string | null }>(
      "insert into users (email, password_hash, approved, signup_source, signup_utm_source) values ($1, 'scrypt$test', true, $2, $3) returning signup_source",
      [`source-${randomUUID()}@example.com`, source, utm],
    );

  it("takes a word from the list and plain campaign codes", async () => {
    expect((await insert("demo", "newsletter_1"))[0].signup_source).toBe("demo");
    expect((await insert(null))[0].signup_source).toBeNull();
  });

  it("refuses anything else: a made-up word, or a campaign word that is not a plain code", async () => {
    await expect(insert("somewhere")).rejects.toMatchObject({ code: "23514" });
    await expect(insert("demo", "Dana Ortiz <dana@example.com>")).rejects.toMatchObject({ code: "23514" });
    await expect(insert("demo", "x".repeat(41))).rejects.toMatchObject({ code: "23514" });
  });
});
