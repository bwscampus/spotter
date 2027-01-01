import type { LiveTeam } from "@/lib/live/board";
import { namesTeam } from "@/lib/storylines/compute";
import { noteWords } from "@/lib/yourBoard/contents";
import { factCards, matchupRows } from "@/lib/yourBoard/info";
import type { MatchupRow } from "./info";
import { teamTotals } from "./stats";

// =============================================================================
// The two teams side by side on the built-in board and on paper (Jed, Dec 30:
// "the score by quarter and comparison on stats you know. Not just straight
// rosters"): one table of every number we have for both, and one of the score
// by quarter. From the schedules, the team stats their files had (0062), and
// the players' season stats added up. A number we don't have is left out. Pure.
// =============================================================================

export type Compared = {
  /** What the schedules and the files say, most useful first. */
  rows: MatchupRow[];
  /** The players' stats added up, for what no file said. */
  added: MatchupRow[];
};

const plain = (label: string) =>
  label
    .toLowerCase()
    .replace(/\b(team|total|avg|average|per|a|game|season)\b/g, " ")
    .replace(/[^a-z0-9%]+/g, " ")
    .trim();
/** "Rushing" and "Rushing yards", "Team AVG" and "Batting average": the same number twice. */
const same = (a: string, b: string) => {
  const [x, y] = [plain(a) || "batting", plain(b) || "batting"];
  return x === y || x.startsWith(`${y} `) || y.startsWith(`${x} `);
};

export function compared(away: LiveTeam, home: LiveTeam, sport: string): Compared {
  // Each team's header has its record, its league record and its streak.
  // A number only one team has isn't compared (SPEC): it stays with that team (alone, ownBoxes.ts).
  const all = matchupRows(away, home, { away: null, home: null }, 1).rows.filter(
    ({ label, away: a, home: h }) => a && h && !["Record", "League", "Streak"].includes(label),
  );
  // Scoring leads: on a full board the last rows go first (StoryBoards.tsx).
  const scoring = ({ label }: MatchupRow) => /^(points|goals|runs|allowed)\b/i.test(label);
  const rows = [...all.filter(scoring), ...all.filter((row) => !scoring(row))];
  const [a, h] = [new Map(teamTotals(away.players, sport)), new Map(teamTotals(home.players, sport))];
  const added = [...a].flatMap(([label, value]): MatchupRow[] => {
    const other = h.get(label);
    return other === undefined || rows.some((row) => same(row.label, label)) ? [] : [{ label, away: value, home: other }];
  });
  return { rows, added };
}

/** "58.2 PPG": the averages the matchup leaves out because the other team has none, for the team's own header. */
export const alone = (team: LiveTeam, them: LiveTeam): string[] =>
  team.numbers.filter((n) => n.label !== "League" && !them.numbers.some((m) => m.label === n.label)).map((n) => `${n.value} ${n.label}`);

/** One team's score by quarter: "Harbor State 87 104 61 68", then its opponents'. */
export type QuarterRow = { side: "away" | "home"; label: string; cells: string[] };
export type Quarters = { title: string; cols: string[]; rows: QuarterRow[]; lines: { side: "away" | "home"; text: string }[] };

const US = /^(us|own|team|for|scored|points( for)?)$/i;
const THEM = /^(opp|opps|opponents?|them|against|allowed|points against)\.?$/i;

/** Both teams' score by quarter (or half, set, period, inning), under one row of headings when they have the same ones. */
export function quarters(away: LiveTeam, home: LiveTeam, sport: string): Quarters[] {
  const out: Quarters[] = [];
  for (const team of [away, home]) {
    const [card] = factCards(team, "quarters", sport, null);
    if (!card) continue;
    const { side } = team;
    const lines = card.lines.map((line) => ({ side, text: noteWords(line) }));
    const [table] = [card.table ?? (card.pairs.length ? { cols: [], rows: card.pairs } : null)];
    // The first column names whose score it is, when it isn't a number.
    const named = Boolean(table?.rows.every((row) => !/^\d/.test(row[0])));
    const rows = (table?.rows ?? []).map((row, i): QuarterRow => {
      const said = named ? row[0] : "";
      const them = said ? THEM.test(said) : i > 0;
      // "Lions" or "LHS" over "Opponents" is the team, whatever its file calls it.
      const own = !them && (!said || US.test(said) || namesTeam(said, team) || (table!.rows.length === 2 && THEM.test(table!.rows[1 - i][0])));
      return { side, label: own ? team.school : them ? "Opponents" : said, cells: named ? row.slice(1) : row };
    });
    // Rows that never name the team ("Home", "Away"): say whose they are.
    if (!rows.some((row) => row.label === team.school)) for (const row of rows) row.label = `${team.school}: ${row.label}`;
    const cols = table?.cols.length ? (named ? table.cols.slice(1) : table.cols) : [];
    const alike = out.find(
      (q) => q.cols.length === cols.length && q.cols.every((col, i) => col.toLowerCase() === cols[i].toLowerCase()) && (!cols.length || q.rows.length > 0),
    );
    if (alike) {
      alike.rows.push(...rows);
      alike.lines.push(...lines);
    } else out.push({ title: card.title, cols, rows, lines });
  }
  return out;
}

/** Whether there's anything to compare. */
export function hasMatchup(away: LiveTeam, home: LiveTeam, sport: string): boolean {
  const { rows, added } = compared(away, home, sport);
  return rows.length + added.length > 0;
}
