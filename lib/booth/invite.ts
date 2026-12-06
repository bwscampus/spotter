import { gameName } from "@/lib/email/gameEmails";
import { inviteEmail, inviteWhen } from "@/lib/email/inviteEmail";

// The words the Invite and Join pages build from a booth game (SPEC, Booth
// Partner Invite; Jed, Dec 6), as plain functions so they're tested without a page.

export interface InviteGame {
  home: string;
  away: string;
  homeSchool: string;
  awaySchool: string;
  neutral: boolean;
  startsAt: Date | null;
  timeZone: string | null;
  host: string;
}

/** Where the zone is unknown (a game started on the spot), Central, like the emails (0053). */
const FALLBACK_ZONE = "America/Chicago";
const zoneOf = (game: Pick<InviteGame, "timeZone">) => game.timeZone ?? FALLBACK_ZONE;

/** "Kettle Creek Comets at Ashford Glen Falcons". */
export const matchupOf = (game: Pick<InviteGame, "home" | "away" | "neutral">) => (game.neutral ? `${game.home} vs. ${game.away}` : `${game.away} at ${game.home}`);

/** "Friday, December 11, 7:00 PM", or "Today" for a game started on the spot. */
export function whenOf(game: Pick<InviteGame, "startsAt" | "timeZone">): string {
  if (!game.startsAt) return "Today";
  return inviteWhen({ startsAt: game.startsAt, timeZone: zoneOf(game) });
}

/** The email the host sees and sends. */
export function emailFor(game: InviteGame, joinUrl: string, replies: boolean) {
  return inviteEmail(
    {
      host: game.host,
      game: { home: game.homeSchool, away: game.awaySchool, neutral: game.neutral, startsAt: game.startsAt ?? new Date(), timeZone: zoneOf(game) },
    },
    joinUrl,
    replies,
  );
}

/** "Joined today at 9:40 AM", "Joined Thursday at 4:12 PM", or "Joined December 1 at 8:05 PM", in the game's zone. */
export function joinedLine(at: Date, game: Pick<InviteGame, "timeZone">, now: Date = new Date()): string {
  const timeZone = zoneOf(game);
  const day = (d: Date) => d.toLocaleDateString("en-CA", { timeZone });
  const time = at.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit", timeZone });
  const daysAgo = Math.round((Date.parse(day(now)) - Date.parse(day(at))) / 86_400_000);
  const when =
    daysAgo === 0
      ? "today"
      : daysAgo > 0 && daysAgo < 7
        ? at.toLocaleDateString("en-US", { weekday: "long", timeZone })
        : at.toLocaleDateString("en-US", { month: "long", day: "numeric", timeZone });
  return `Joined ${when} at ${time}`;
}

/** The game named as the emails name it: "Kettle Creek at Ashford Glen". */
export const schoolsOf = (game: Pick<InviteGame, "homeSchool" | "awaySchool" | "neutral">) =>
  gameName({ home: game.homeSchool, away: game.awaySchool, neutral: game.neutral });
