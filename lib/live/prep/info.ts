import type { LiveTeam } from "@/lib/live/board";
import { namesTeam } from "@/lib/storylines/compute";
import { leaders } from "./stats";

// =============================================================================
// Team facts on the prep board (Jed, Dec 22): the matchup table under the
// storylines, and the tiles that fill the space a section leaves. Every row is
// from the two schedules and the players' stats; one we don't have is left out.
// =============================================================================

export type Info = {
  key: string;
  title: string;
  rows: [string, string][];
  /** The team's own boxes (ownBoxes.ts) also have words and tables. */
  lines?: string[];
  table?: { cols: string[]; rows: string[][] } | null;
};
export type MatchupRow = { label: string; away: string; home: string };

const played = (team: LiveTeam) => team.results.filter((g) => g.result && !g.today);
const tally = (results: readonly string[]) => {
  const n = (letter: string) => results.filter((r) => r.startsWith(letter)).length;
  return `${n("W")}-${n("L")}${n("T") ? `-${n("T")}` : ""}`;
};
/** The team's earlier games against this opponent. */
const meetings = (team: LiveTeam, them: LiveTeam) => played(team).filter((g) => namesTeam(g.opponent, them));

export function matchup(away: LiveTeam, home: LiveTeam): MatchupRow[] {
  const rows: MatchupRow[] = [];
  const add = (label: string, a: string | null | undefined, h: string | null | undefined) => {
    // One side known is still worth reading; its other cell stays empty.
    if (a || h) rows.push({ label, away: a ?? "", home: h ?? "" });
  };
  add("Record", away.record, home.record);
  const number = (team: LiveTeam, label: string) => team.numbers.find((n) => n.label === label)?.value;
  for (const label of new Set([...away.numbers, ...home.numbers].map((n) => n.label))) add(label, number(away, label), number(home, label));
  add("Streak", away.streak, home.streak);
  const last = (team: LiveTeam) => {
    const five = played(team).slice(-5);
    return five.length === 5 ? tally(five.map((g) => g.result!)) : null;
  };
  add("Last 5", last(away), last(home));
  // From either schedule: the other side of it is the same games.
  const [a, h] = [meetings(away, home), meetings(home, away)];
  const flip = (results: string[]) => results.map((r) => (r.startsWith("W") ? "L" : r.startsWith("L") ? "W" : r));
  const [as, hs] = [a.map((g) => g.result!), h.map((g) => g.result!)];
  if (as.length || hs.length) add("Head to head", tally(as.length >= hs.length ? as : flip(hs)), tally(hs.length > as.length ? hs : flip(as)));
  return rows;
}

const size = (box: Info) => box.rows.length + (box.lines?.length ?? 0) + (box.table?.rows.length ?? 0);

/** The tiles for one team, most useful first; `own` are the boxes its files had. The team's record, averages and streak are on its header already (Jed, Dec 30: nothing twice). */
export function teamInfo(team: LiveTeam, them: LiveTeam, sport: string, own: readonly Info[] = []): Info[] {
  const last = played(team).slice(-5).reverse();
  return [
    // As many as the tile has room for, the latest first (prep.css).
    { key: "latest", title: "Latest games", rows: last.map((g): [string, string] => [`${g.site === "at" ? "@ " : ""}${g.opponent}`, g.result!]) },
    ...own.filter((box) => size(box) > 1),
    { key: "leaders", title: "Leaders", rows: leaders(team.players, sport) },
    { key: "against", title: `Against ${them.mascot || them.school}`, rows: meetings(team, them).map((g): [string, string] => [g.date, g.result!]) },
    ...own.filter((box) => size(box) === 1),
  ].filter((info) => info.rows.length > 0 || info.lines?.length || info.table);
}
