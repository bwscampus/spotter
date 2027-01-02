import { playerNumbers } from "@/lib/live/prep/stats";
import { tableKeys } from "@/lib/live/said/items";
import type { LiveGame } from "@/lib/server/repo/live";
import { heardGame, label, play } from "./harness";
import type { Lines } from "./types";

/** "w-3 Season PTS", "l-9 rush Season YDS", "away Streak": the item a table's line means. */
export function keyOf(want: string, game: LiveGame): string {
  if (/^(story|fact):/.test(want)) return want;
  const team = want.match(/^(away|home) (.+)$/);
  if (team) return `team|${team[1]}|${team[2].toLowerCase()}`;
  const [, id, group, row, col] = want.match(/^(\S+) (?:([a-z]+) )?(Season|Last \d+|Last game|Totals) (\S+)$/)!;
  const player = [...game.away.players, ...game.home.players].find((p) => p.id === id)!;
  const signs: Record<string, RegExp> = { qb: /^C-A$/, rush: /^CAR$/, rec: /^REC$/, def: /^TKL$/, kick: /^FG$/, bat: /^AVG$/, pitch: /^ERA$/ };
  const table = playerNumbers(player, null, game.sport).tables.find((t) => !group || t.cols.some((c) => signs[group].test(c.label)))!;
  const at = table.cols.findIndex((c) => c.label === col);
  return tableKeys(id, game.sport, table)(row, at, table.rows.find((r) => r.name === row)!.cells[at]!);
}

const same = (want: string, got: string) => (/^(story|fact):/.test(want) ? got.startsWith(want) : want === got);

export function score({ sport, lines }: Lines) {
  const wrong: string[] = [];
  const missed: string[] = [];
  let should = 0;
  for (const line of lines) {
    const game = heardGame(sport, line.twins);
    const got = play(game, line).map((key) => label(key, game));
    const want = line.gray.map((w) => keyOf(w, game));
    const extra = got.filter((g) => !want.some((w) => same(w, g)));
    const lost = want.filter((w) => !got.some((g) => same(w, g)));
    if (extra.length) wrong.push(`"${line.said}" grayed ${extra.join(", ")}`);
    if (want.length) should += 1;
    if (lost.length) missed.push(`"${line.said}" missed ${lost.join(", ")}`);
  }
  return { wrong, missed, should, rate: (should - missed.length) / should };
}
