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
  /** A basketball game of their own: it can have live stats (Jed, Dec 29). */
  liveStats?: true;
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

/** A scheduled game whose start time has gone by without it being started (shown dimmed, Jed, Dec 2). */
export function hasPassed(game: Pick<GameRow, "kind" | "startsAt">, now: number): boolean {
  return game.kind === "scheduled" && game.startsAt !== null && Date.parse(game.startsAt) < now;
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
