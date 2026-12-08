import { inviteWhen } from "@/lib/email/inviteEmail";

// The print page's date line, worked out on the server (the email words stay out of the print screen's bundle).

/**
 * The page's date line: "Friday, December 11, 7:00 PM" in the game's own zone, the date alone
 * for a game with no start time (one started on the spot), or nothing.
 */
export function printWhen(game: { startsAt: Date | null; timeZone: string | null; date: string | null }): string {
  if (game.startsAt) return inviteWhen({ startsAt: game.startsAt, timeZone: game.timeZone ?? "America/Chicago" });
  if (!game.date) return "";
  // A calendar date, so read at noon UTC: never a day off in any zone.
  return new Date(`${game.date}T12:00:00Z`).toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric", timeZone: "UTC" });
}
