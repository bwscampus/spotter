import type { GameStatus, LiveBox, StatLine } from "./box";

// =============================================================================
// What the live board and the Live stats page are told about a game's feed, and
// the words they say it in. A number is never shown as current when it isn't:
// past STALE_MS the board says how old it is instead of "Tonight".
// =============================================================================

export type FeedProblem = "timeout" | "unreachable" | "refused" | "not_found" | "unreadable";
export type NoStats = {
  state: "none";
  why: FeedProblem | "other_game" | "other_players";
  /** The game the feed has instead. */
  showing?: { away: string | null; home: string | null; date: string | null };
};
export type LiveStats = {
  state: "ok";
  status: GameStatus;
  period: string | null;
  clock: string | null;
  home: { score: number | null; matched: number; unmatched: string[] };
  away: { score: number | null; matched: number; unmatched: string[] };
  /** Feed players who have numbers tonight but aren't surely anyone on our rosters. */
  missing: string[];
  date: string;
  /** By our own player ids. Only players with something in their line. */
  lines: Record<string, StatLine>;
  /** How long ago the feed was last read, and last changed, when this was sent. */
  ageMs: number;
  quietMs: number;
  /** Why the newest read failed. The numbers are from the last good one. */
  problem: FeedProblem | null;
};
export type LiveView = LiveStats | NoStats;

export type Read = { box: LiveBox; readAt: number; changedAt: number; problem: FeedProblem | null };

/** TUNING: three missed reads is old; a feed that says the same thing this long during a game is worth a word. */
export const POLL_MS = 10_000;
export const STALE_MS = 30_000;
const QUIET_MS = 3 * 60_000;

export function ago(ms: number): string {
  const seconds = Math.floor(ms / 1000);
  if (seconds < 60) return `${seconds} sec ago`;
  const minutes = Math.floor(seconds / 60);
  return minutes < 60 ? `${minutes} min ago` : `${Math.floor(minutes / 60)} hr ${minutes % 60} min ago`;
}

/** What goes before a player's numbers. `since` is how long ago the view arrived. */
export function lineLabel(view: LiveStats, since: number): string {
  const age = view.ageMs + since;
  return view.status === "final" ? "Final" : age <= STALE_MS ? "Tonight" : ago(age);
}

const WHY: Record<NoStats["why"], string> = {
  timeout: "SIDEARM didn't answer",
  unreachable: "SIDEARM can't be reached",
  refused: "SIDEARM refused the request",
  not_found: "SIDEARM has no game at that address",
  unreadable: "SIDEARM's answer couldn't be read",
  other_game: "SIDEARM isn't showing this game yet",
  other_players: "The players at that address aren't on your rosters",
};
export const whyText = (why: NoStats["why"]) => WHY[why];

/** The live stats bar: the score, where the game is, and how fresh it is. `view` null: nothing has come yet. */
export function barText(
  view: LiveView | null,
  names: { home: string; away: string },
  since: number,
  lost: boolean,
): { score: string; note: string; warn: boolean } {
  if (!view) return { score: "Live stats", note: lost ? "Can't be reached. Trying again." : "Getting the first numbers", warn: lost };
  if (view.state === "none") return { score: "Live stats", note: `${WHY[view.why]}. No live numbers are shown.`, warn: true };
  const { home, away, status } = view;
  const score = home.score === null || away.score === null ? "No score in the feed" : `${names.away} ${away.score}, ${names.home} ${home.score}`;
  const when = status === "final" ? "Final" : status === "before" ? "Not started" : [view.period, view.clock].filter(Boolean).join(", ");
  const age = view.ageMs + since;
  const old = age > STALE_MS;
  const quiet = status === "live" && view.quietMs + since > QUIET_MS;
  const notes = [
    old ? `Old numbers, from ${ago(age)}. ${view.problem ? WHY[view.problem] : "Can't be reached"}` : `Updated ${ago(age)}`,
    quiet && !old ? `nothing new for ${Math.floor((view.quietMs + since) / 60_000)} min` : null,
  ];
  if (view.missing.length) notes.push(`${view.missing.length} not matched`);
  return { score: [score, when].filter(Boolean).join(" · "), note: notes.filter(Boolean).join(" · "), warn: old || quiet };
}
