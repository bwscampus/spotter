import { APP_NAME } from "@/lib/brand";
import { escapeHtml } from "./layout";
import { addDays, localDate, localHour, zonedTime } from "./schedule";

// The daily "who signed up" email to StatCast itself (Jed, Dec 14). His morning brief reads the subject
// and the lines, so their format is a contract: don't reword them. It carries a time, the account's name
// and how it signed up, and nothing else: no address, no team, no player.

/** The day and the clock are Pacific, whatever the server's own zone. */
export const DIGEST_ZONE = "America/Los_Angeles";
/** The digest goes on the first hourly tick at or after this hour. */
export const DIGEST_HOUR = 6;

/** The Pacific date whose sign-ups are due at `now` ("2026-12-13"), or null before 6 AM. */
export function dueDigestDay(now: Date): string | null {
  if (localHour(now, DIGEST_ZONE) < DIGEST_HOUR) return null;
  return addDays(localDate(now, DIGEST_ZONE), -1);
}

/** Pacific midnight to the next Pacific midnight: 23 or 25 hours on the days the clocks change. */
export function dayWindow(day: string): { from: Date; to: Date } {
  return { from: zonedTime(day, 0, 0, DIGEST_ZONE), to: zonedTime(addDays(day, 1), 0, 0, DIGEST_ZONE) };
}

export interface Signup {
  at: Date;
  name: string | null;
  method: "google" | "email";
}

/** A name on one line, without the column mark. A name that looks like an address is left out. */
function cleanName(name: string | null): string {
  const clean = (name ?? "").replace(/\s+/g, " ").replace(/\|/g, "/").trim();
  return !clean || clean.includes("@") ? "(no name yet)" : clean;
}

const clock = new Intl.DateTimeFormat("en-US", { timeZone: DIGEST_ZONE, hour: "numeric", minute: "2-digit", hour12: true });

/** "9:05 AM". Node writes a narrow no-break space before AM; the brief expects a plain one. */
function time(at: Date): string {
  return clock.format(at).replace(/\s/g, " ");
}

/** The email: one line per account, oldest first (the caller's order). */
export function signupDigestEmail(day: string, signups: readonly Signup[], appUrl: string): { subject: string; text: string; html: string } {
  const lines = signups.map((s) => `${time(s.at)} | ${cleanName(s.name)} | ${s.method === "google" ? "Google" : "Email link"}`);
  const body = lines.length > 0 ? lines : ["No new accounts."];
  const admin = `${appUrl.replace(/\/+$/, "")}/admin`;
  const subject = `${APP_NAME} sign-ups for ${day}: ${signups.length}`;
  const text = [...body, `Full details: ${admin}`].join("\n");
  const html = `<!doctype html>
<html lang="en">
<body>
${body.map((line) => `<p style="margin:0;font-size:18px;">${escapeHtml(line)}</p>`).join("\n")}
<p style="font-size:18px;">Full details: <a href="${escapeHtml(admin)}">${escapeHtml(admin)}</a></p>
</body>
</html>`;
  return { subject, text, html };
}
