// =============================================================================
// A live box score from an official feed (Jed, Dec 29), in our own words: no
// provider's field names here (./sidearm.ts has SIDEARM's). Two rules hold
// everywhere: a number the feed doesn't give is left out, never zero and never
// guessed; and a feed player is one of ours only when the number and the last
// name both agree. Anything unsure is left off the board and listed.
// =============================================================================

/** What we show, in the order we show it. */
export const STATS = ["pts", "fg", "tp", "ft", "reb", "ast", "stl", "blk", "to", "pf", "min"] as const;
export type Stat = (typeof STATS)[number];
export const STAT_LABELS: Record<Stat, string> = {
  pts: "PTS",
  fg: "FG",
  tp: "3P",
  ft: "FT",
  reb: "REB",
  ast: "AST",
  stl: "STL",
  blk: "BLK",
  to: "TO",
  pf: "PF",
  min: "MIN",
};

/** A player's numbers as printed ("5-9" for shots). A stat the feed left out isn't here. */
export type StatLine = Partial<Record<Stat, string>>;

export type FeedPlayer = { number: string | null; name: string; last: string | null; line: StatLine };
export type FeedTeam = { name: string | null; score: number | null; players: FeedPlayer[] };
export type GameStatus = "before" | "live" | "final" | "unknown";
export type LiveBox = {
  status: GameStatus;
  /** "1st half", "Q3", "OT". */
  period: string | null;
  clock: string | null;
  /** The day it's on, "2026-12-29": two when it starts near midnight and the feed gives only a UTC time. */
  dates: string[];
  /** The website of the school whose feed it is. */
  site: string | null;
  home: FeedTeam;
  away: FeedTeam;
};

export type RosterPlayer = { id: string; jersey: string | null; last: string };
export type RosterTeam = { school: string; mascot: string | null; players: readonly RosterPlayer[] };

/** A line with something in it: a player who hasn't come in (nothing, or all zeros) has none yet. */
export function hasPlayed(line: StatLine): boolean {
  return Object.values(line).some((value) => /[1-9]/.test(value));
}

/** "14 PTS, 5-9 FG, 6 REB". */
export const lineText = (line: StatLine, only: readonly Stat[] = STATS): string =>
  only.flatMap((stat) => (line[stat] === undefined ? [] : [`${line[stat]} ${STAT_LABELS[stat]}`])).join(", ");
