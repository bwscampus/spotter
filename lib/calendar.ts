import { APP_NAME } from "@/lib/brand";

// "Remind me tonight at 7" on the phone's continue page (Jed, Dec 2; SPEC
// research, phone-to-laptop handoff): a calendar file the phone opens in its
// own calendar app. It holds the plain page address, never a sign-in link,
// so no sign-in key ends up in a synced calendar.

const REMINDER_HOUR = 19;

/** When the reminder is for: 7 pm today, or tomorrow if 7 pm has passed. */
export function reminderTime(now: Date): { at: Date; tonight: boolean } {
  const at = new Date(now);
  at.setHours(REMINDER_HOUR, 0, 0, 0);
  if (at.getTime() > now.getTime()) return { at, tonight: true };
  at.setDate(at.getDate() + 1);
  return { at, tonight: false };
}

/** The button's words, which follow the clock. */
export function reminderLabel(now: Date): string {
  return reminderTime(now).tonight ? "Remind me tonight at 7" : "Remind me tomorrow at 7";
}

const pad = (n: number) => String(n).padStart(2, "0");
/** iCalendar's UTC form: 20261202T030000Z. */
const icsTime = (d: Date) =>
  `${d.getUTCFullYear()}${pad(d.getUTCMonth() + 1)}${pad(d.getUTCDate())}T${pad(d.getUTCHours())}${pad(d.getUTCMinutes())}${pad(d.getUTCSeconds())}Z`;
/** Commas, semicolons and backslashes are escaped in iCalendar text. */
const icsText = (s: string) => s.replace(/[\;,]/g, (c) => `\\${c}`).replace(/\n/g, "\\n");

/** A one-event calendar file (RFC 5545): 15 minutes at the reminder time, with an alert as it starts. */
export function reminderIcs(now: Date, url: string, uid: string): string {
  const { at } = reminderTime(now);
  const end = new Date(at.getTime() + 15 * 60 * 1000);
  const title = `Open ${APP_NAME} on your laptop`;
  return [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    `PRODID:-//${APP_NAME}//Reminder//EN`,
    "CALSCALE:GREGORIAN",
    "BEGIN:VEVENT",
    `UID:${uid}`,
    `DTSTAMP:${icsTime(now)}`,
    `DTSTART:${icsTime(at)}`,
    `DTEND:${icsTime(end)}`,
    `SUMMARY:${icsText(title)}`,
    `DESCRIPTION:${icsText(`Pick up where you left off: ${url}`)}`,
    `URL:${url}`,
    "BEGIN:VALARM",
    "ACTION:DISPLAY",
    `DESCRIPTION:${icsText(title)}`,
    "TRIGGER:PT0M",
    "END:VALARM",
    "END:VEVENT",
    "END:VCALENDAR",
  ].join("\r\n");
}
