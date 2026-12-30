import type { LivePlayer } from "@/lib/live/board";
import type { Placed } from "@/lib/live/prep/sections";
import { playerNumbers, readLine, readSeason, type PlayerNumbers, type StatKind, type StatTable } from "@/lib/live/prep/stats";
import type { ExtraLine } from "./contents";
import type { Face } from "./layout";

// =============================================================================
// A player's numbers in the order and words the uploaded board uses (Jed, Dec
// 26: "putting stats in the same order they would for all players"). A board
// says "GP/GS", an upload saves "GP 14, GS 14": labels are matched by what they
// mean, two printed as one are put together, and a number we don't have is left
// out, never a dash. Pure.
// =============================================================================

export type Stat = { label: string; value: string };

/** The same stat by its other names, for every sport. The first is the one the others are looked up by. */
const SAME: readonly (readonly string[])[] = [
  ["PPG", "PTS", "POINTS", "PTS/G", "TP", "PT", "AVG PTS", "P/G"],
  ["RPG", "REB", "REBOUNDS", "REB/G", "TRB", "TOT REB", "RB", "R/G"],
  ["APG", "AST", "ASSISTS", "AST/G", "A", "A/G"],
  ["SPG", "STL", "STEALS", "STL/G", "ST"],
  ["BPG", "BLK", "BLOCKS", "BLK/G", "BK"],
  ["MPG", "MIN AVG", "MIN", "MINUTES", "MIN/G", "MINS"],
  ["TOPG", "TO", "TURNOVERS", "TOV"],
  ["ORPG", "OREB", "OR", "O REB"],
  ["FG%", "FG PCT", "FGP", "FG", "FG PERCENTAGE"],
  ["3P%", "3PT%", "3FG%", "3PT", "3P", "3-PT%", "3FG", "3PT FG%"],
  ["FT%", "FT PCT", "FTP", "FT"],
  ["GP", "G", "GAMES", "GMS", "MP"],
  ["GS", "STARTS", "ST"],
  ["HIGH", "HI", "SEASON HIGH", "HIGH GAME"],
  ["C-A", "CMP-ATT", "C/A", "COMP-ATT", "C/ATT", "COMP/ATT", "CA"],
  ["CMP", "COMP", "C", "COMPLETIONS"],
  ["PCT", "CMP%", "COMP%", "COMP PCT"],
  ["YDS", "YARDS", "YD", "YDG"],
  ["TD", "TDS", "TOUCHDOWNS"],
  ["INT", "INTS", "INTERCEPTIONS", "I"],
  ["CAR", "ATT", "CARRIES", "RUSHES", "RUSH", "ATTEMPTS"],
  ["REC", "RECEPTIONS", "CATCHES", "CTH"],
  ["AVG", "YPC", "YPR", "Y/C", "Y/R", "AVERAGE", "AVE"],
  ["LONG", "LNG", "LG"],
  ["TKL", "TACKLES", "TT", "TOT", "TOTAL", "TCK", "TAK", "TK"],
  ["TFL", "TFLS", "T4L"],
  ["SCK", "SACKS", "SACK", "SK", "SACKS-YDS"],
  ["PBU", "PD", "PDS", "BU", "PASS BREAKUPS"],
  ["FF", "FORCED FUMBLES"],
  ["FR", "FUMBLE RECOVERIES"],
  ["XP", "PAT", "XPS", "EP"],
  ["IN20", "I20", "INSIDE 20"],
  ["PUNTS", "NO", "NO."],
  ["RBI", "RBIS"],
  ["HR", "HOMERS", "HOME RUNS"],
  ["R", "RUNS"],
  ["H", "HITS"],
  ["2B", "DOUBLES"],
  ["3B", "TRIPLES"],
  ["SB", "STEALS", "STOLEN BASES"],
  ["BB", "WALKS", "BBS"],
  ["K", "SO", "STRIKEOUTS", "KS"],
  ["OPS", "OBPS"],
  ["ERA", "E.R.A."],
  ["IP", "INNINGS"],
  ["SV", "SAVES", "SVS"],
  ["GOALS", "G", "GLS"],
  ["ASSISTS", "A", "AST"],
  ["P", "PTS", "POINTS", "TP"],
  ["+/-", "PM", "PLUS/MINUS", "+-"],
  ["SOG", "SHOTS", "S", "SH"],
  ["PIM", "PIMS", "PEN MIN"],
  ["GAA", "G.A.A."],
  ["SV%", "SVP", "SAVE%", "SV PCT", "SAVE PCT"],
  ["KILLS", "K", "K/S", "KPS", "KILLS/SET"],
  ["DIGS", "D", "DIG", "D/S", "DPS", "DIGS/SET"],
  ["TB", "BLOCKS", "BLK", "BLKS", "B/S", "BPS", "TOT BLKS"],
  ["ACES", "ACE", "SA", "SA/S", "SVC ACES"],
  ["HIT%", "HITTING%", "ATT%", "PCT", "HITTING PCT", "EFF"],
  ["SETS", "SP", "S"],
  ["RCV", "RECEPTIONS", "REC", "R%"],
];
const INDEX = new Map<string, string[]>();
for (const names of SAME) for (const name of names) INDEX.set(name, [...new Set([...(INDEX.get(name) ?? []), ...names])]);

const tidy = (label: string) => label.trim().toUpperCase().replace(/\s+/g, " ").replace(/[.:]$/, "");
/** The labels a stat may be saved under, the one asked for first. */
export const namesOf = (label: string): string[] => {
  const key = tidy(label);
  return [key, ...(INDEX.get(key) ?? []).filter((name) => name !== key)];
};

/** A table a label names in front of its stat: "RUSH YDS". */
const TABLES: readonly [RegExp, RegExp][] = [
  [/^(PASS|PASSING)\s+/, /pass/i],
  [/^(RUSH|RUSHING|RU)\s+(?=\S)/, /rush/i],
  [/^(REC|RECEIVING)\s+(?=\S)/, /^rec/i],
  [/^(KR|KICK RET|KO RET)\s+/, /kick.*ret|kr/i],
  [/^(PR|PUNT RET)\s+/, /punt.*ret|pr/i],
];
/** The table a player's own numbers are in, by what they play. */
const OWN: Partial<Record<StatKind, RegExp>> = {
  qb: /pass/i,
  rush: /rush/i,
  rec: /^rec/i,
  front: /def|tack/i,
  back: /def|tack/i,
  kick: /kick(?!.*ret)|field goal/i,
  punt: /punt(?!.*ret)/i,
  bat: /bat|hit/i,
  pitch: /pitch/i,
  goalie: /goal/i,
};

type Line = ReturnType<typeof readLine>;
type Source = Pick<LivePlayer, "season" | "games" | "lead" | "more" | "position">;
const read = new WeakMap<object, Line[]>();
function linesOf(player: Source): Line[] {
  let lines = read.get(player);
  if (!lines) read.set(player, (lines = readSeason(player.season)));
  return lines;
}

const TOTALS = /total/i;
const decimal = (text: string) => /\.\d/.test(text);
const plain = (text: string) => Number(text.replace(/[,%+]/g, ""));

/** Labels that are a per-game average by name. */
const PER_GAME = /^([PRASBM]PG|TOPG|ORPG|.*\/G)$/;

function find(lines: readonly Line[], names: readonly string[]): string | null {
  for (const name of names) for (const line of lines) if (line.cells.has(name)) return line.cells.get(name)!;
  return null;
}

/** One label's number for a player in a section of `kind`, or null when the upload has none. */
export function statOf(player: Source, label: string, kind: StatKind | null, sport: string): string | null {
  const key = tidy(label);
  const all = linesOf(player);
  const season = all.filter((line) => !line.table || !TOTALS.test(line.table));
  const own = kind ? OWN[kind] : undefined;
  // Their own table first, then ones with no name, then any other.
  const mine = own ? [...season.filter((l) => l.table && own.test(l.table)), ...season.filter((l) => !l.table)] : season;

  for (const [prefix, table] of TABLES) {
    if (!prefix.test(key)) continue;
    const from = season.filter((line) => line.table && table.test(line.table));
    const value = find(from, namesOf(key.replace(prefix, "")));
    if (value !== null) return value;
  }
  const said = find(mine, [key]);
  if (said !== null && !(PER_GAME.test(key) && !decimal(said))) return said;
  const worked = fromTable(player, key, kind, sport);
  const close = find(mine, namesOf(key).slice(1));
  if (close !== null) {
    // "PPG" asked, "PTS 272" saved: a total, which the games played turn into an average.
    if (sport === "basketball" && PER_GAME.test(key) && !decimal(close)) {
      const games = plain(find(all, ["GP", "GAMES", "G"]) ?? "");
      if (games > 0 && plain(close) > games) return (plain(close) / games).toFixed(1);
    }
    return worked !== null && decimal(worked) && !decimal(close) && PER_GAME.test(key) ? worked : close;
  }
  if (worked !== null) return worked;
  // Two stats printed as one: "GP/GS", "A/S", "FGM-FGA", "G-A-PTS".
  const parts = key.split(/[/-]/).filter(Boolean);
  if (parts.length > 1 && parts.length < 4) {
    const values = parts.map((part) => statOf(player, part, kind, sport));
    if (values.every((v): v is string => v !== null)) return values.join(key.includes("/") ? "/" : "-");
  }
  return null;
}

const TRIED: readonly [RegExp, readonly string[]][] = [
  [/^FG%$/, ["FG-FGA", "FGM-FGA", "FG"]],
  [/^3(P|PT|FG)%$/, ["3FG-FGA", "3P-3PA", "3PM-3PA", "3PT", "3P", "3FG"]],
  [/^FT%$/, ["FT-FTA", "FTM-FTA", "FT"]],
];
/** Sheets print .000 for someone who never took a shot: that isn't a percentage. */
function neverTried(player: Source, label: string, value: string, sport: string): boolean {
  if (sport !== "basketball" || /[1-9]/.test(value)) return false;
  const shots = TRIED.find(([percent]) => percent.test(tidy(label)))?.[1];
  return shots !== undefined && /^0-0$/.test(find(linesOf(player), shots) ?? "");
}

/** Numbers the built-in board works out from what was saved (a completion pair, a shooting percentage from makes and tries). */
function fromTable(player: Source, key: string, kind: StatKind | null, sport: string): string | null {
  const names = namesOf(key);
  const table = numbersFor(player, kind, sport).tables[0];
  const row = table?.rows.find((r) => r.name === "Season");
  if (!row) return null;
  const at = table.cols.findIndex((col) => names.includes(col.label));
  return at < 0 ? null : row.cells[at];
}

const worked = new WeakMap<object, Map<string, PlayerNumbers>>();
export function numbersFor(player: Source, kind: StatKind | null, sport: string): PlayerNumbers {
  let kinds = worked.get(player);
  if (!kinds) worked.set(player, (kinds = new Map()));
  const key = `${sport}:${kind}`;
  let numbers = kinds.get(key);
  if (!numbers) kinds.set(key, (numbers = playerNumbers(player, kind, sport)));
  return numbers;
}

/** What a board with no stat labels for a position shows: the ones every call of it uses. */
const USUAL: Record<StatKind, string[]> = {
  hoops: ["PPG", "RPG", "APG", "FG%", "3P%", "FT%"],
  bat: ["AVG", "HR", "RBI", "OBP"],
  pitch: ["W-L", "ERA", "IP", "K", "BB"],
  qb: ["C-A", "YDS", "TD", "INT"],
  rush: ["CAR", "YDS", "TD", "AVG"],
  rec: ["REC", "YDS", "TD", "AVG"],
  front: ["TKL", "TFL", "SCK", "FF"],
  back: ["TKL", "INT", "PBU", "TFL"],
  kick: ["FG", "LONG", "XP", "PTS"],
  punt: ["PUNTS", "AVG", "LONG", "IN20"],
  volley: ["K", "DIG", "BLK", "ACE", "HIT%"],
  libero: ["DIG", "RCV", "ACE", "AST"],
  skater: ["G", "A", "PTS", "+/-"],
  goalie: ["W-L-T", "GAA", "SV%", "SO"],
};
export const usualStats = (kind: StatKind | null): string[] => (kind ? USUAL[kind] : []);

/** A usual average the upload gave only as a total, with no games to divide by, goes by the total's name: 272 PTS, never 272 PPG. */
const TOTAL_NAME: Record<string, string> = { PPG: "PTS", RPG: "REB", APG: "AST" };
const asTotal = (stat: Stat, player: Source): Stat =>
  TOTAL_NAME[stat.label] && !decimal(stat.value) && find(linesOf(player), ["GP", "GAMES", "G"]) === null ? { ...stat, label: TOTAL_NAME[stat.label] } : stat;

const cache = new WeakMap<object, Map<string, Stat[]>>();

/** The stats a player shows at rest, in the board's order. A board's labels that nobody at the position has (a pitcher under hitting columns) fall back to the usual ones. */
export function restStats(placed: Pick<Placed, "player" | "kind">, face: Pick<Face, "stats">, sport: string): Stat[] {
  const { player, kind } = placed;
  let made = cache.get(player);
  if (!made) cache.set(player, (made = new Map()));
  const key = `${kind}|${face.stats.join(",")}`;
  let stats = made.get(key);
  if (stats) return stats;
  const pick = (labels: readonly string[]) =>
    labels.flatMap((label): Stat[] => {
      const value = statOf(player, label, kind, sport);
      return value === null || neverTried(player, label, value, sport) ? [] : [{ label, value }];
    });
  stats = pick(face.stats);
  // No labels (a blank template, only boxes to write in), or one number out of eight: the board's columns are for another position.
  if (stats.length < Math.min(2, face.stats.length || 2)) {
    const usual = pick(usualStats(kind)).map((stat) => asTotal(stat, player));
    if (usual.length > stats.length) stats = usual;
  }
  if (!stats.length && !face.stats.length) stats = [...player.lead, ...player.more].slice(0, 6).map(({ label, value }) => ({ label, value }));
  if (!stats.length) stats = player.lead.map(({ label, value }) => ({ label, value }));
  // A setter's number is assists, whatever columns the board gives everyone.
  if (sport === "volleyball" && /^(S|SETTER)\b/i.test(player.position) && !stats.some((s) => /^(A|AST|A\/S|APS|ASSISTS)/i.test(s.label)))
    stats = [...pick(["A/S"]), ...stats].slice(0, Math.max(4, stats.length));
  made.set(key, stats);
  return stats;
}

/** How much someone plays: basketball's minutes, then points; elsewhere games, at bats and innings. */
export function playingTime(placed: Pick<Placed, "player" | "kind">, sport: string): number {
  const number = (label: string) => Number((statOf(placed.player, label, placed.kind, sport) ?? "").replace(/[^\d.]/g, "")) || 0;
  return sport === "basketball" ? number("MPG") * 10 + number("PPG") : number("GP") + number("AB") / 10 + number("IP");
}

const WORDS: Record<string, string> = {
  YDS: "yds",
  TKL: "tkl",
  SCK: "sacks",
  CAR: "car",
  REC: "rec",
  AVG: "avg",
  LONG: "long",
  PUNTS: "punts",
  PTS: "pts",
  REB: "reb",
  AST: "ast",
};
/** Numbers that say what they are without a label: "14-11-25", "8-1". */
export const SAYS_ITSELF = /^(G-A-P(TS)?|W-L(-[TO]L?)?|\+\/-)$/i;
/** "148 car", "811 yds", "9 TD". */
export const statParts = (stats: readonly Stat[]): string[] =>
  stats.map(({ label, value }) =>
    SAYS_ITSELF.test(label) || (/^sv%?$/i.test(label) && value.startsWith(".")) ? value : `${value} ${WORDS[label.toUpperCase()] ?? label}`,
  );
/** "148 car, 811 yds, 9 TD, 5.5 avg". */
export const statLine = (stats: readonly Stat[]): string => statParts(stats).join(", ");

const GAMES = /^(GP|GS|G|GP[/-]GS|GAMES|STARTS)$/i;

/** A lineman's 0 INT and a libero's 0.00 kills say nothing: left out where the numbers don't stand in columns. */
export function telling(stats: readonly Stat[], sport: string): readonly Stat[] {
  if (sport !== "football" && sport !== "volleyball") return stats;
  // Games played alone aren't a stat to put in big type: they're in the open player's table.
  if (sport === "football" && stats.every(({ label }) => GAMES.test(label))) return [];
  const some = stats.filter(({ value }) => /[1-9]/.test(value));
  return some.length ? some : stats;
}

/** "9-8-17 G-A-PTS" as three stats, for a face too narrow for it on one line. */
export const apart = (stats: readonly Stat[]): readonly Stat[] =>
  stats.flatMap((stat) => {
    const labels = stat.label.split("-");
    const values = stat.value.split("-");
    return /^G-A-P/i.test(stat.label) && values.length === labels.length ? labels.map((label, i) => ({ label, value: values[i] })) : [stat];
  });

/** The labels at least one of a group has a number for, in the board's order: where numbers stand in columns, each keeps its place. */
export function labelsOf(players: readonly Pick<Placed, "player" | "kind">[], face: Pick<Face, "stats">, sport: string): string[] {
  const have = new Map<string, number>();
  for (const placed of players) for (const { label } of restStats(placed, face, sport)) have.set(label, (have.get(label) ?? 0) + 1);
  const asked = face.stats.filter((label) => have.has(label));
  return asked.length
    ? asked
    : [...have]
        .sort((a, b) => b[1] - a[1])
        .slice(0, 6)
        .map(([label]) => label);
}

/** The second line some boards print under the averages: season totals, the last game, last year or a career. */
export function secondStats(placed: Pick<Placed, "player" | "kind">, face: Face, sport: string): { name: string; values: (string | null)[] } | null {
  if (!face.second) return null;
  const { player, kind } = placed;
  const labels = face.stats.length ? face.stats : usualStats(kind);
  if (face.second === "totals" || face.second === "last") {
    const lines = linesOf(player).filter((line) => line.table && TOTALS.test(line.table));
    const table = numbersFor(player, kind, sport).tables[0];
    const row = table?.rows.find((r) => r.name === (face.second === "totals" ? "Totals" : "Last game"));
    const values = labels.map((label) => {
      const names = namesOf(label);
      if (face.second === "totals") {
        const said = find(lines, names);
        if (said !== null) return said;
      }
      const at = table?.cols.findIndex((col) => names.includes(col.label)) ?? -1;
      return row && at >= 0 ? row.cells[at] : null;
    });
    // A shooting percentage under the same percentage says nothing.
    const kept = values.map((v, i) => (/%/.test(labels[i]) || v === statOf(player, labels[i], kind, sport) ? null : v));
    return kept.some(Boolean) ? { name: face.second === "totals" ? "Totals" : "Last game", values: kept } : null;
  }
  const line = (player as LivePlayer).extra?.lines.find((l) => (face.second === "year" ? /last|prev|20\d\d/i : /career/i).test(l.label));
  if (!line) return null;
  const cells = readLine(line.text).cells;
  const values = labels.map((label) => namesOf(label).flatMap((name) => cells.get(name) ?? [])[0] ?? null);
  return values.some(Boolean) ? { name: line.label, values } : null;
}

// -----------------------------------------------------------------------------
// An open player: everything we have (Jed, Dec 26: "getting all information in
// when they say the player's name")
// -----------------------------------------------------------------------------

export type OpenNumbers = {
  tables: StatTable[];
  /** Season numbers no table has a column for. */
  more: Stat[];
  /** Lines that aren't a row of the table: "Career highs", "vs LHP". */
  lines: ExtraLine[];
};

const opened = new WeakMap<object, Map<string, OpenNumbers>>();

export function openNumbers(placed: Pick<Placed, "player" | "kind">, face: Pick<Face, "stats">, sport: string): OpenNumbers {
  const { player, kind } = placed;
  let made = opened.get(player);
  if (!made) opened.set(player, (made = new Map()));
  const key = `${kind}|${face.stats.join(",")}`;
  const had = made.get(key);
  if (had) return had;

  const [first, ...others] = numbersFor(player, kind, sport).tables;
  const extra = (player as LivePlayer).extra;
  const said: ExtraLine[] = [...((player as LivePlayer).career ?? []).map((text) => ({ label: "Career", text })), ...(extra?.lines ?? [])];
  const lines: ExtraLine[] = [];
  let main = first ? inBoardOrder(first, face.stats) : null;
  for (const line of said) {
    const cells = readLine(line.text).cells;
    const values = main?.cols.map((col) => namesOf(col.label).flatMap((name) => cells.get(name) ?? [])[0] ?? null) ?? [];
    // Two or more of the table's numbers, and nothing the table would drop: it's another row of it.
    const matched = values.filter((v) => v !== null).length;
    if (main && matched >= 2 && matched >= cells.size - 1) main = { ...main, rows: [...main.rows, { name: line.label, cells: values }] };
    else if (!lines.some((l) => l.text === line.text)) lines.push(line);
  }
  const tables = main ? [main, ...others] : others;
  // A column the season has no number in (kills, when only the last game counted them) shows nothing of it.
  const shown = new Set(
    tables.flatMap((t) =>
      t.cols.flatMap((col, i) =>
        t.rows.some((r) => r.name === "Season") && !t.rows.some((r) => r.name === "Season" && r.cells[i] !== null) ? [] : namesOf(col.label),
      ),
    ),
  );
  const more: Stat[] = [];
  const add = (label: string, value: string | null) => {
    const names = namesOf(label);
    if (
      value === null ||
      names.some((n) => shown.has(n)) ||
      (/^[^/-]+(-[^/-]+)+$/.test(label) && label.split("-").every((part) => shown.has(tidy(part)))) ||
      more.some((s) => names.includes(tidy(s.label)))
    )
      return;
    more.push({ label, value });
  };
  for (const label of face.stats) add(label, statOf(player, label, kind, sport));
  for (const line of linesOf(player))
    if (!line.table || !TOTALS.test(line.table))
      // An AVG is saved twice, once with the column before it ("TD AVG"): the same number, said once.
      for (const [label, value] of line.cells) {
        // A college basketball sheet's three AVGs: minutes a game is news, points and rebounds are in the table.
        if (sport === "basketball" && line.cells.has("PTS AVG")) {
          if (label === "MIN AVG") add("MPG", value);
          if (label === "MIN" || label === "TOT" || label.endsWith("AVG")) continue;
        }
        if (!(label.endsWith(" AVG") && line.cells.get("AVG") === value)) add(label, value);
      }
  // No table and nothing readable: the numbers as the upload saved them.
  if (!tables.length && !more.length) for (const { label, value } of [...player.lead, ...player.more]) add(label, value);
  const all = { tables, more: more.slice(0, 18), lines };
  made.set(key, all);
  return all;
}

/** The table's columns in the board's order, then the ones it didn't have. */
function inBoardOrder(table: StatTable, asked: readonly string[]): StatTable {
  const rank = (label: string) => {
    const names = namesOf(label);
    const i = asked.findIndex((a) => names.includes(tidy(a)));
    return i < 0 ? asked.length : i;
  };
  const order = table.cols.map((col, i) => ({ i, at: rank(col.label) })).sort((a, b) => a.at - b.at || a.i - b.i);
  return { cols: order.map(({ i }) => table.cols[i]), rows: table.rows.map((row) => ({ ...row, cells: order.map(({ i }) => row.cells[i]) })) };
}
