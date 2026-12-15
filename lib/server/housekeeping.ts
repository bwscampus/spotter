import { EVENTS_KEEP_DAYS } from "@/lib/legal/keep";
import { query } from "./db";
import { sendDueSignupDigest } from "./signupDigest";

// =============================================================================
// The cleanup the database can't schedule for itself: Railway's Postgres has no
// pg_cron, so the app server runs it, a minute after it starts and then on a
// timer. Every step is idempotent, so a second replica or a restart running it
// again is harmless.
//
// The clean slate (Dec 1) removed the old code that called these, but not the
// rows they clean up. Shared game logs hold players' last names, and the
// privacy policy promises they go after their keep date: that promise can't
// wait for the rebuild. Each step is a SQL function from db/migrations or one
// statement, so nothing here depends on code that is gone.
// =============================================================================

const MINUTE_MS = 60 * 1000;
const HOUR_MS = 60 * MINUTE_MS;
const DAY_MS = 24 * HOUR_MS;

/** Wrong-password counts nobody has touched in this many days (0036_signin_lockouts.sql). */
const FORGET_LOCKOUTS_AFTER_DAYS = 2;

/** Daily: shared game logs and crash reports past their keep dates, drafts never started, old lockout counts, finished sign-in rows. */
const DAILY: readonly string[] = [
  "select public.delete_expired_shared_logs()",
  "select public.delete_old_client_errors()",
  "select public.delete_stale_drafts()",
  `delete from signin_lockouts where last_failed_at < now() - make_interval(days => ${FORGET_LOCKOUTS_AFTER_DAYS})`,
  // Sign-in (0039): ended sessions, used-up or expired link tokens, and rate-limit counts older than a day.
  "delete from auth_sessions where expires_at < now()",
  "delete from auth_verifications where expires_at < now()",
  "delete from auth_rate_limits where last_request < (extract(epoch from now()) * 1000)::bigint - 86400000",
  // Usage events and the one-tap answers, after the keep period the Privacy page names (lib/legal/keep.ts).
  `delete from app_events where at < now() - make_interval(days => ${EVENTS_KEEP_DAYS})`,
  `delete from feedback_answers where created_at < now() - make_interval(days => ${EVENTS_KEEP_DAYS})`,
];

/** Hourly: a booth guest's read of a host's rosters never outlives the night by much (0031_booth.sql). */
const HOURLY: readonly string[] = ["select public.end_stale_booth_games()"];

async function run(name: string, statements: readonly string[]): Promise<void> {
  for (const sql of statements) {
    try {
      await query(sql);
    } catch (error) {
      // A code, never the statement's data.
      console.error(`[StatCast] ${name} cleanup step failed (${(error as { code?: string }).code ?? "unknown"}).`);
    }
  }
}

export function startHousekeeping(): void {
  if (!process.env.DATABASE_URL) return;
  setTimeout(() => void run("Daily", DAILY), MINUTE_MS).unref();
  setInterval(() => void run("Daily", DAILY), DAY_MS).unref();
  setTimeout(() => void run("Hourly", HOURLY), MINUTE_MS).unref();
  setInterval(() => void run("Hourly", HOURLY), HOUR_MS).unref();
  // The "who signed up" email goes on the first of these ticks at or after 6 AM Pacific (lib/server/signupDigest.ts).
  setTimeout(() => void sendDueSignupDigest(), MINUTE_MS).unref();
  setInterval(() => void sendDueSignupDigest(), HOUR_MS).unref();
}
