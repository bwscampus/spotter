import { createHash } from "node:crypto";
import { query, type Queryable } from "./db";

// =============================================================================
// The pause after wrong passwords (db/migrations/0036_signin_lockouts.sql).
//
// Five wrong tries in a row for one address pause password sign-in for that
// address for 15 minutes. It counts by address, whether or not the address has
// an account, so the answers here never say which addresses do. Google sign-in
// and password reset never look at this, so the owner always has a way in.
// =============================================================================

// =============================================================================
// TUNING (Jed, Nov 30)
// =============================================================================

/** Wrong tries in a row before the pause. */
export const MAX_WRONG_TRIES = 5;
/** How long the pause lasts, and how long a wrong try is remembered. */
export const LOCKOUT_MINUTES = 15;
/** Rows untouched for this long are deleted by the daily cleanup. */
const FORGET_AFTER_DAYS = 2;

// =============================================================================

/** The table's key: the address is never stored, only this. */
export function emailHash(email: string): string {
  return createHash("sha256").update(email.trim().toLowerCase()).digest("hex");
}

/** Seconds until this address may try a password again, or 0 when it is not paused. */
export async function lockedForSeconds(email: string, client?: Queryable): Promise<number> {
  const rows = await query<{ seconds: string | number | null }>(
    "select ceil(extract(epoch from (locked_until - now()))) as seconds from signin_lockouts where email_hash = $1 and locked_until > now()",
    [emailHash(email)],
    client,
  );
  return Math.max(0, Number(rows[0]?.seconds ?? 0));
}

export interface WrongTry {
  /** Tries left before the pause. 0 means this one started it. */
  triesLeft: number;
  /** Seconds the pause lasts from now, or 0. */
  lockedForSeconds: number;
}

/**
 * Counts one wrong try. One statement, so two tries at once are both counted.
 * A try after a quiet spell starts the count again at 1.
 */
export async function recordWrongTry(email: string, client?: Queryable): Promise<WrongTry> {
  const rows = await query<{ failures: number; seconds: string | number | null }>(
    `insert into signin_lockouts as l (email_hash, failures, last_failed_at, locked_until)
     values ($1, 1, now(), null)
     on conflict (email_hash) do update set
       failures = case when l.last_failed_at < now() - make_interval(mins => $3) then 1 else least(l.failures + 1, 100) end,
       last_failed_at = now(),
       locked_until = case
         when (case when l.last_failed_at < now() - make_interval(mins => $3) then 1 else l.failures + 1 end) >= $2
         then now() + make_interval(mins => $3)
         else null
       end
     returning failures, ceil(extract(epoch from (locked_until - now()))) as seconds`,
    [emailHash(email), MAX_WRONG_TRIES, LOCKOUT_MINUTES],
    client,
  );
  const row = rows[0];
  return { triesLeft: Math.max(0, MAX_WRONG_TRIES - (row?.failures ?? 1)), lockedForSeconds: Math.max(0, Number(row?.seconds ?? 0)) };
}

/** The address signed in, or set a new password: its wrong tries are forgotten. */
export async function clearWrongTries(email: string, client?: Queryable): Promise<void> {
  await query("delete from signin_lockouts where email_hash = $1", [emailHash(email)], client);
}

/** The daily cleanup: rows nobody has touched in days. */
export async function deleteOldLockouts(client?: Queryable): Promise<void> {
  await query("delete from signin_lockouts where last_failed_at < now() - make_interval(days => $1)", [FORGET_AFTER_DAYS], client);
}
