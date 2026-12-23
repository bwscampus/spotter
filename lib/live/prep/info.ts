import type { LiveTeam } from "@/lib/live/board";
import { namesTeam } from "@/lib/storylines/compute";
import { leaders } from "./stats";

// =============================================================================
// Team facts on the prep board (Jed, Dec 22): the matchup table under the
// storylines, and the tiles that fill the space a section leaves. Every row is
// from the two schedules and the players' stats; one we don't have is left out.
// =============================================================================

export type Info = { title: string; rows: [string, string][] };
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

const LONG: Record<string, string> = { PPG: "Points", GF: "Goals", GA: "Allowed" };

/** The tiles for one team, most useful first. */
export function teamInfo(team: LiveTeam, them: LiveTeam, sport: string): Info[] {
  const stats: [string, string][] = [
    ...team.numbers.map((n): [string, string] => [LONG[n.label] ?? n.label, n.value]),
    ...(team.streak ? [["Streak", team.streak] as [string, string]] : []),
  ];
  const last = played(team).slice(-5).reverse();
  return [
    { title: `Last ${last.length}`, rows: last.map((g): [string, string] => [`${g.site === "at" ? "@ " : ""}${g.opponent}`, g.result!]) },
    { title: "Leaders", rows: leaders(team.players, sport) },
    { title: "Team stats", rows: stats },
    { title: `Against ${them.mascot || them.school}`, rows: meetings(team, them).map((g): [string, string] => [g.date, g.result!]) },
  ].filter((info) => info.rows.length > 0);
}
