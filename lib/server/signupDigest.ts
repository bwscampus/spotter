import { dayWindow, dueDigestDay, signupDigestEmail } from "@/lib/email/signupDigest";
import { sendSignupDigest } from "./email";
import { claimDigest, markDigestSent, releaseDigest, signupsBetween } from "./repo/signups";

// The daily "who signed up" email (Jed, Dec 14), tried on every hourly tick (lib/server/housekeeping.ts):
// sent once, on the first tick at or after 6 AM Pacific, to DAILY_SIGNUPS_TO. Without that variable or
// RESEND_API_KEY it does nothing. Logs carry a count or a code, never a name or an address.

export async function sendDueSignupDigest(now = new Date(), env: Record<string, string | undefined> = process.env): Promise<void> {
  const to = env.DAILY_SIGNUPS_TO?.trim();
  const appUrl = env.APP_URL?.trim();
  if (!to || !appUrl || !env.RESEND_API_KEY?.trim()) return;
  const day = dueDigestDay(now);
  if (!day) return;
  try {
    if (!(await claimDigest(day))) return;
    let sent = false;
    let count = 0;
    try {
      const { from, to: until } = dayWindow(day);
      const signups = await signupsBetween(from, until);
      count = signups.length;
      sent = await sendSignupDigest(to, signupDigestEmail(day, signups, appUrl), `signups/${day}`);
    } finally {
      if (!sent) await releaseDigest(day);
    }
    if (!sent) return;
    await markDigestSent(day);
    console.info(`[StatCast] signup digest sent: ${count}`);
  } catch (error) {
    console.error(`[StatCast] signup digest failed (${(error as { code?: string }).code ?? "unknown"}).`);
  }
}
