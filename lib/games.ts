import { startLabel } from "@/lib/createGame";

// =============================================================================
// The Games tab (SPEC, Home Screen "Games" and "Scheduled Games"; Jed, Dec 2):
// scheduled games in their own table above completed ones. Plain functions,
// so the order, search and labels are tested without a browser.
// =============================================================================

export type GameTeamName = { id: string | null; name: string };

export interface GameRow {
  id: string;
  /** "live" (started, not ended: Resume), "scheduled" (a draft with a start time) or "completed" (an ended game). */
  kind: "live" | "scheduled" | "completed";
  /** ISO start time; null on a completed game called without one. */
  startsAt: string | null;
  /** "2026-12-04": the game's date, for completed games and as a fallback. */
  gameDate: string | null;
  home: GameTeamName;
  away: GameTeamName;
  neutral: boolean;
  /** A booth partner joined. */
  partner: boolean;
  /** Reminder emails for this game (on by default). */
  reminders: boolean;
  /** "52-48", or null until the recap asks for it. */
  finalScore: string | null;
  /** Called as someone else's booth partner: no recap of its own (Jed, Dec 6). */
  guest?: true;
}

/** "Linden Grove Lions at Harbor Point Mariners", or "A vs. B" at a neutral site (Jed, Dec 2). */
export function matchup(game: Pick<GameRow, "home" | "away" | "neutral">): string {
  return game.neutral ? `${game.home.name} vs. ${game.away.name}` : `${game.away.name} at ${game.home.name}`;
}

/** "Fri, Dec 4, 7:00 PM" in the announcer's own time zone, or the date alone. */
export function whenLabel(game: Pick<GameRow, "startsAt" | "gameDate">, timeZone?: string): string {
  if (game.startsAt) return startLabel(new Date(game.startsAt), timeZone);
  if (game.gameDate) {
    const [y, m, d] = game.gameDate.split("-").map(Number);
    return new Date(Date.UTC(y, m - 1, d, 12)).toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric", timeZone: "UTC" });
  }
  return "No date";
}

/** How long after its start time a scheduled game that wasn't started is still today's game: late, not over. */
export const LATE_MS = 12 * 60 * 60 * 1000;

/** A scheduled game that was never started, and whose time is well gone (shown dimmed, Jed, Dec 2). A late one hasn't passed (Jed, Dec 30). */
export function hasPassed(game: Pick<GameRow, "kind" | "startsAt">, now: number): boolean {
  return game.kind === "scheduled" && game.startsAt !== null && now - Date.parse(game.startsAt) >= LATE_MS;
}

const dayOf = (at: number, timeZone?: string) => new Date(at).toLocaleDateString("en-CA", { timeZone });

/**
 * Whether Start game is the thing to press (Jed, Dec 30): the game is on this
 * day in the announcer's time zone, or its start time went by less than
 * LATE_MS ago (a 10 PM game started after midnight). A game with no start
 * time has no other day to be on.
 */
export function isGameDay(game: Pick<GameRow, "startsAt">, now: number, timeZone?: string): boolean {
  if (!game.startsAt) return true;
  const at = Date.parse(game.startsAt);
  return dayOf(at, timeZone) === dayOf(now, timeZone) || (now >= at && now - at < LATE_MS);
}

/** What Start game asks on any other day (Jed, Dec 30): "This game is Tuesday. Start it now?" Null on game day, when it just starts. */
export function startQuestion(game: Pick<GameRow, "startsAt">, now: number, timeZone?: string): string | null {
  if (!game.startsAt || isGameDay(game, now, timeZone)) return null;
  const at = Date.parse(game.startsAt);
  // Whole days apart on the calendar, so a clock change never moves one.
  const days = Math.round((Date.parse(dayOf(at, timeZone)) - Date.parse(dayOf(now, timeZone))) / (24 * 60 * 60 * 1000));
  const day =
    days === 1
      ? "tomorrow"
      : days === -1
        ? "yesterday"
        : days > 1 && days < 7
          ? new Date(at).toLocaleDateString("en-US", { weekday: "long", timeZone })
          : new Date(at).toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric", timeZone });
  return `This game ${days < 0 ? "was" : "is"} ${day}. Start it now?`;
}

/**
 * The games Home shows (Jed, Dec 30): every live one, newest first, then the
 * scheduled ones soonest first. A late game stays until LATE_MS after its
 * start time, so tonight's never drops off at tip-off.
 */
export function homeGames(games: readonly GameRow[], now: number): { live: GameRow[]; next: GameRow[] } {
  return {
    live: games.filter((game) => game.kind === "live").sort((a, b) => at(b) - at(a)),
    next: games.filter((game) => game.kind === "scheduled" && game.startsAt !== null && !hasPassed(game, now)).sort((a, b) => at(a) - at(b)),
  };
}

/** The soonest scheduled game still to come, or null: where the recap's "Invite a partner for next game" goes (Jed, Dec 6). */
export function nextScheduled(games: readonly GameRow[], now: number = Date.now()): GameRow | null {
  let next: GameRow | null = null;
  for (const game of games) {
    if (game.kind !== "scheduled" || game.startsAt === null || Date.parse(game.startsAt) < now) continue;
    if (!next || Date.parse(game.startsAt) < Date.parse(next.startsAt!)) next = game;
  }
  return next;
}

export type GameSortKey = "when" | "teams" | "partner" | "score";
export type GameSort = { key: GameSortKey; dir: "asc" | "desc" };

/** Scheduled: soonest first. Completed: newest first. */
export const SCHEDULED_SORT: GameSort = { key: "when", dir: "asc" };
export const COMPLETED_SORT: GameSort = { key: "when", dir: "desc" };

const at = (game: GameRow) => (game.startsAt ? Date.parse(game.startsAt) : game.gameDate ? Date.parse(`${game.gameDate}T12:00:00Z`) : 0);

function compare(a: GameRow, b: GameRow, key: GameSortKey): number {
  switch (key) {
    case "when":
      return at(a) - at(b);
    case "teams":
      return matchup(a).localeCompare(matchup(b));
    case "partner":
      return Number(a.partner) - Number(b.partner);
    case "score":
      return (a.finalScore ?? "").localeCompare(b.finalScore ?? "", undefined, { numeric: true });
  }
}

export function sortGames(rows: readonly GameRow[], sort: GameSort): GameRow[] {
  const sign = sort.dir === "asc" ? 1 : -1;
  return [...rows].sort((a, b) => sign * compare(a, b, sort.key) || at(a) - at(b) || a.id.localeCompare(b.id));
}

/** The next sort when a heading is clicked: the same column flips; a new one starts the natural way. */
export function nextGameSort(current: GameSort, key: GameSortKey): GameSort {
  if (current.key === key) return { key, dir: current.dir === "asc" ? "desc" : "asc" };
  return { key, dir: key === "partner" ? "desc" : "asc" };
}

const fold = (text: string) => text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

/** The games whose teams or date have every word typed, accents and case ignored. */
export function searchGames(rows: readonly GameRow[], query: string, timeZone?: string): GameRow[] {
  const words = fold(query).split(/\s+/).filter(Boolean);
  if (words.length === 0) return [...rows];
  return rows.filter((game) => {
    const text = fold(`${matchup(game)} ${whenLabel(game, timeZone)}`);
    return words.every((word) => text.includes(word));
  });
}
