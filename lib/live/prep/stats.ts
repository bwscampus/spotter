import { statItems, type LivePlayer, type LiveStat } from "@/lib/live/board";
import { footballRoles } from "@/lib/live/football";
import { isScoringStat } from "@/lib/live/scoringWords";

// =============================================================================
// A player's numbers on the prep board (Jed, Dec 22): the three that rest on
// the board, the recent-form line, and the table an open player shows (Season,
// Last 5, Last game, Totals). Read from the lines an upload saved ("Rushing:
// ATT 88, YDS 455" or "PPG 12.5") and its game-by-game lines. Nothing is
// guessed: a number is one the upload printed, or arithmetic on ones it did,
// and a number we don't have is left out.
// =============================================================================

export type StatKind = "hoops" | "bat" | "pitch" | "qb" | "rush" | "rec" | "front" | "back" | "kick" | "punt" | "volley" | "libero" | "skater" | "goalie";

/** `total`: a season total where the sport's boards show an average (the upload gave no games played). */
export type Cell = { label: string; value: string; total?: boolean };
export type StatRow = { name: string; cells: (string | null)[] };
export type StatTable = { cols: { label: string; scoring: boolean }[]; rows: StatRow[] };
export type PlayerNumbers = {
  /** The three that rest on the board, each only when we have it. */
  rest: (Cell | null)[];
  /** Recent form: "L5" and "19.6 · 4.3 · 5.4". */
  recent: { label: string; text: string } | null;
  /** The tables an open player shows: this section's first, then any other job they have numbers for. */
  tables: StatTable[];
  /** Their upload has none of this section's stats: what it does have, labelled ("12 MIN · 3 TO"). */
  other: string | null;
};

type Labels = readonly string[];
type Col = {
  label: string;
  from?: Labels;
  /** Printed per-game averages of the same stat, and what the average is called at rest. */
  avg?: Labels;
  rest?: string;
  /** Printed per set (volleyball): what rests on the board when there's no count or average. */
  set?: Labels;
  /** Two counts shown as one: "155-236". */
  pair?: readonly [Labels, Labels];
  /** A rate worked out from two counts when it isn't printed: [made, tried, decimals, times]. */
  ratio?: readonly [Labels, Labels, number, number];
  /** The best of the games, not their sum (a long run). */
  max?: boolean;
  /** Only from a table with this name, when the stat's label is used in more than one. */
  table?: RegExp;
};
type Spec = {
  /** The tables it's in. */
  table: RegExp | null;
  /** A line with no table name is this kind's only when it has one of these. */
  signs?: Labels;
  /** Lines with one of these belong to another kind. */
  not?: Labels;
  /** Season numbers are per-game averages, with a Totals row. */
  averaged?: boolean;
  recent: number;
  cols: readonly Col[];
  /** Two kinds with the same numbers are told once. */
  group: string;
};

const H: Labels = ["H", "HITS"];
const AB: Labels = ["AB"];
const YDS: Labels = ["YDS", "YARDS"];
const TD: Labels = ["TD", "TDS"];
const LONG: Labels = ["LNG", "LONG", "LG"];
const CAR: Labels = ["CAR", "ATT", "RUSH", "CARRIES"];
const REC: Labels = ["REC", "RECEPTIONS", "CATCHES"];
const TKL: Labels = ["TKL", "TOT", "TACKLES", "TT", "TOTAL", "TOT TKL"];
const PITCHING: Labels = ["ERA", "IP", "WHIP", "BAA", "OBA"];
const FGM: Labels = ["FGM", "FG MADE"];
const FGA: Labels = ["FGA", "FG ATT"];

const rate = (label: string, from: Labels, made: Labels, tried: Labels): Col => ({ label, from, ratio: [made, tried, 1, 100] });

/** Volleyball stats printed per set: a season column of their own, since the games beside them are per match. */
const PER_SET: readonly Col[] = ["K/S", "D/S", "B/S", "A/S"].map((label) => ({ label, from: [label] }));

const SPECS: Record<StatKind, Spec> = {
  hoops: {
    table: null,
    averaged: true,
    recent: 5,
    group: "hoops",
    cols: [
      { label: "PTS", rest: "PPG", from: ["PTS", "POINTS", "TP"], avg: ["PPG", "PTS/G", "PTS AVG", "TP AVG"] },
      { label: "REB", rest: "RPG", from: ["REB", "TRB", "TOT", "REBOUNDS"], avg: ["RPG", "REB/G", "REB AVG", "TRB AVG", "TOT AVG"] },
      { label: "AST", rest: "APG", from: ["AST", "ASSISTS", "A"], avg: ["APG", "AST/G", "AST AVG"] },
      { label: "STL", from: ["STL", "ST", "STEALS"], avg: ["SPG", "STL/G"] },
      { label: "BLK", from: ["BLK", "BS", "BLOCKS"], avg: ["BPG", "BLK/G"] },
      rate("FG%", ["FG%"], FGM, FGA),
      rate("3P%", ["3P%", "3PT%", "3FG%"], ["3PM", "3FGM", "3PTM"], ["3PA", "3FGA", "3PTA"]),
      rate("FT%", ["FT%"], ["FTM"], ["FTA"]),
    ],
  },
  bat: {
    table: /bat|hit|offen/i,
    signs: ["AB", "AVG", "RBI", "OBP"],
    not: PITCHING,
    recent: 7,
    group: "bat",
    cols: [
      { label: "AVG", from: ["AVG", "BA"], ratio: [H, AB, 3, 1] },
      { label: "HR", from: ["HR"] },
      { label: "RBI", from: ["RBI", "RBIS"] },
      { label: "AB", from: AB },
      { label: "H", from: H },
      { label: "R", from: ["R", "RUNS"] },
      { label: "SB", from: ["SB"] },
      { label: "OBP", from: ["OBP"] },
    ],
  },
  pitch: {
    table: /pitch/i,
    signs: PITCHING,
    recent: 0,
    group: "pitch",
    cols: [
      { label: "ERA", from: ["ERA"] },
      { label: "IP", from: ["IP"] },
      { label: "K", from: ["K", "SO"] },
      { label: "W-L", from: ["W-L"], pair: [["W"], ["L"]] },
      { label: "H", from: H },
      { label: "BB", from: ["BB"] },
      { label: "WHIP", from: ["WHIP"] },
    ],
  },
  qb: {
    table: /pass/i,
    signs: ["CMP", "COMP", "C-A", "C/ATT", "CMP-ATT"],
    recent: 3,
    group: "qb",
    cols: [
      {
        label: "C-A",
        from: ["C-A", "C/A", "C/ATT", "CMP-ATT", "COMP-ATT"],
        pair: [
          ["C", "CMP", "COMP"],
          ["ATT", "A"],
        ],
      },
      { label: "YDS", from: YDS },
      { label: "TD", from: TD },
      { label: "INT", from: ["INT", "INTS"] },
      { label: "RTG", from: ["RTG", "QBR", "RATE", "RATING", "QB RATE"] },
    ],
  },
  rush: {
    table: /rush/i,
    signs: ["CAR", "CARRIES"],
    recent: 3,
    group: "rush",
    cols: [
      { label: "CAR", from: CAR },
      { label: "YDS", from: YDS },
      { label: "TD", from: TD },
      { label: "AVG", from: ["AVG", "YPC", "Y/C"], ratio: [YDS, CAR, 1, 1] },
      { label: "LONG", from: LONG, max: true },
    ],
  },
  rec: {
    table: /^rec/i,
    signs: REC,
    recent: 3,
    group: "rec",
    cols: [
      { label: "REC", from: REC },
      { label: "YDS", from: YDS },
      { label: "TD", from: TD },
      { label: "AVG", from: ["AVG", "YPR", "Y/R"], ratio: [YDS, REC, 1, 1] },
      { label: "LONG", from: LONG, max: true },
    ],
  },
  front: {
    table: /def|tack|sack/i,
    signs: ["TKL", "TACKLES", "TFL", "SOLO", "SACKS"],
    recent: 3,
    group: "defense",
    cols: [
      { label: "TKL", from: TKL },
      { label: "TFL", from: ["TFL", "TFLS"] },
      { label: "SCK", from: ["SCK", "SACKS", "SACK", "SK"] },
      { label: "INT", from: ["INT", "INTS"] },
      { label: "FF", from: ["FF"] },
    ],
  },
  back: {
    table: /def|tack|sack|inter/i,
    signs: ["TKL", "TACKLES", "PBU", "PD", "SOLO"],
    recent: 3,
    group: "defense",
    cols: [
      { label: "TKL", from: TKL },
      { label: "INT", from: ["INT", "INTS"] },
      { label: "PBU", from: ["PBU", "PD", "PDS", "BU"] },
      { label: "TFL", from: ["TFL", "TFLS"] },
      { label: "FF", from: ["FF"] },
    ],
  },
  kick: {
    table: /kick(?!.*ret)|field goal|^pat/i,
    signs: ["FG", "FGM", "FGA", "PAT", "XPM"],
    recent: 0,
    group: "kick",
    cols: [
      { label: "FG", from: ["FG", "FGM-FGA", "FG-FGA"], pair: [FGM, FGA] },
      { label: "LNG", from: LONG, max: true },
      { label: "PTS", from: ["PTS", "POINTS"] },
      {
        label: "PAT",
        from: ["PAT", "XP"],
        pair: [
          ["PATM", "XPM", "PAT MADE"],
          ["PATA", "XPA", "PAT ATT"],
        ],
      },
    ],
  },
  punt: {
    table: /punt(?!.*ret)/i,
    signs: ["PUNTS", "IN20"],
    recent: 0,
    group: "punt",
    cols: [
      { label: "AVG", from: ["AVG", "Y/P"] },
      { label: "LNG", from: LONG, max: true },
      { label: "IN20", from: ["IN20", "I20", "IN 20"] },
      { label: "PUNTS", from: ["PUNTS", "NO", "PUNT", "P"] },
    ],
  },
  volley: {
    table: null,
    averaged: true,
    recent: 5,
    group: "volley",
    cols: [
      { label: "K", from: ["K", "KILLS"], avg: ["K/M"], set: ["K/S"] },
      { label: "DIG", from: ["D", "DIG", "DIGS"], avg: ["D/M"], set: ["D/S"] },
      { label: "BLK", from: ["TB", "BLK", "BLOCKS", "BLKS", "TOT BLKS"], avg: ["B/M"], set: ["B/S"] },
      { label: "ACE", from: ["SA", "ACE", "ACES"], avg: ["SA/M"] },
      { label: "AST", from: ["AST", "ASSISTS"], avg: ["A/M"] },
      { label: "HIT%", from: ["HIT%", "PCT", "HITTING%"] },
      ...PER_SET,
    ],
  },
  libero: {
    table: null,
    averaged: true,
    recent: 5,
    group: "volley",
    cols: [
      { label: "DIG", from: ["D", "DIG", "DIGS"], avg: ["D/M"], set: ["D/S"] },
      { label: "RCV", from: ["RCV", "R", "REC", "RECEPTIONS"], avg: ["R/M"] },
      { label: "ACE", from: ["SA", "ACE", "ACES"], avg: ["SA/M"] },
      { label: "AST", from: ["AST", "ASSISTS"], avg: ["A/M"] },
      ...PER_SET,
    ],
  },
  skater: {
    table: null,
    not: ["GAA", "SV%"],
    recent: 5,
    group: "skater",
    cols: [
      { label: "G", from: ["G", "GOALS"] },
      { label: "A", from: ["A", "AST", "ASSISTS"] },
      { label: "PTS", from: ["PTS", "P", "POINTS"] },
      { label: "+/-", from: ["+/-", "PM"] },
      { label: "SOG", from: ["SOG", "S", "SHOTS"] },
      { label: "PIM", from: ["PIM"] },
    ],
  },
  goalie: {
    table: /goal/i,
    signs: ["GAA", "SV%", "SVS", "SAVES"],
    recent: 5,
    group: "goalie",
    cols: [
      { label: "GAA", from: ["GAA"] },
      { label: "SV%", from: ["SV%", "SVP", "SV PCT", "SAVE%"], ratio: [["SV", "SVS", "SAVES"], ["SA", "SHOTS AGAINST"], 3, 1] },
      { label: "W", from: ["W", "WINS"] },
      { label: "W-L-T", from: ["W-L-T", "W-L", "RECORD"] },
      { label: "SO", from: ["SO", "SHUTOUTS"] },
      { label: "SAVES", from: ["SV", "SVS", "SAVES"] },
    ],
  },
};

const KINDS: Record<string, readonly StatKind[]> = {
  basketball: ["hoops"],
  baseball: ["bat", "pitch"],
  softball: ["bat", "pitch"],
  football: ["qb", "rush", "rec", "front", "back", "kick", "punt"],
  volleyball: ["volley"],
  ice_hockey: ["skater", "goalie"],
};

/** The three labels a section of this kind rests with. */
export const restLabels = (kind: StatKind): string[] => SPECS[kind].cols.slice(0, 3).map((col) => col.rest ?? col.label);
/** "Last 5", or what recent form is called for this kind. */
export const recentName = (kind: StatKind): string => (kind === "pitch" ? "Last" : SPECS[kind].recent ? `Last ${SPECS[kind].recent}` : "");

// -----------------------------------------------------------------------------
// Reading lines
// -----------------------------------------------------------------------------

type Line = { table: string | null; cells: Map<string, string> };

/** "Rushing: ATT 88, YDS 455" as its table and cells. Plus-minus is read too, which the older tile's parser leaves out. */
export function readLine(text: string): Line {
  // Any heading an upload prints: "Rushing", "2026-27 Season", "Batting (League)".
  const named = text.match(/^([^:,]{1,60}):\s+(.*)$/) ?? text.match(/^([A-Za-z][A-Za-z /&-]{0,30}):(.*)$/);
  const cells = new Map<string, string>();
  let before = "";
  for (const raw of statItems(named ? named[2] : text)) {
    const item = raw.trim();
    const labelFirst = item.match(/^(\S.*?)\s+([+-]?\.?\d[\d.,:%/-]*)$/);
    const valueFirst = item.match(/^([+-]?\.?\d[\d.,:%/-]*)\s+(\S.*)$/);
    const [label, value] = labelFirst ? [labelFirst[1], labelFirst[2]] : valueFirst ? [valueFirst[2], valueFirst[1]] : ["", ""];
    const key = label.toUpperCase();
    if (!key) continue;
    // "GP-GS 9-8" is games played and starts.
    const both = /^GP\s*[-/]\s*GS$/.test(key) ? value.match(/^(\d+)[-/](\d+)$/) : null;
    if (both) {
      if (!cells.has("GP")) cells.set("GP", both[1]);
      if (!cells.has("GS")) cells.set("GS", both[2]);
    } else if (!cells.has(key)) cells.set(key, value);
    // College sheets print an AVG after minutes, after rebounds and after points: each is the average of the column before it.
    if (key === "AVG") cells.set(`${before} AVG`, value);
    before = key;
  }
  return { table: named ? named[1].trim() : null, cells };
}

/** Some of the season's games: "Conference Games Only". */
export const SOME_GAMES = /\b(conf|conference|league|region|district|division)\b/i;
/** A player's season lines, the whole season's before a part of it, so the season's number is the one found first. */
export function readSeason(season: readonly string[] | undefined): Line[] {
  const lines = (season ?? []).map(readLine);
  const part = (line: Line) => line.table !== null && SOME_GAMES.test(line.table);
  return [...lines.filter((line) => !part(line)), ...lines.filter(part)];
}

/** Tables that are nobody's section: their columns share labels with ones that are (a receiver's PTS, a returner's YDS). */
const NOBODYS = /scor|return|purpose|fielding|penalt/i;

function belongs(line: Line, spec: Spec, sport: string): boolean {
  if (line.table && spec.table) {
    if (spec.table.test(line.table)) return true;
    // Another section's table, by name. A general one ("Season Stats") says nothing, so its columns decide.
    if (NOBODYS.test(line.table) || (KINDS[sport] ?? []).some((kind) => SPECS[kind].table?.test(line.table!))) return false;
  }
  if (spec.not?.some((label) => line.cells.has(label))) return false;
  if (line.table && !spec.table) return true;
  return !spec.signs || spec.signs.some((label) => line.cells.has(label));
}

const number = (text: string | null): number | null => {
  if (text === null || !/^[+-]?[\d,]*\.?\d+%?$/.test(text)) return null;
  return Number(text.replace(/[,%+]/g, ""));
};

/** The first of these labels the lines carry, as printed. */
function printed(lines: readonly Line[], labels: Labels | undefined): string | null {
  for (const label of labels ?? []) for (const line of lines) if (line.cells.has(label)) return line.cells.get(label)!;
  return null;
}
const count = (lines: readonly Line[], labels: Labels | undefined) => number(printed(lines, labels));

const decimals = (n: number, places: number) => n.toFixed(places).replace(places === 3 ? /^0(?=\.)/ : /$^/, "");
const plain = (n: number) => (Number.isInteger(n) ? String(n) : n.toFixed(1));

function ratio(made: number | null, tried: number | null, col: Col): string | null {
  if (!col.ratio || made === null || !tried) return null;
  const value = (made / tried) * col.ratio[3];
  // "100", not "100.0": the widest a percentage gets.
  return decimals(value, value === 100 ? 0 : col.ratio[2]);
}

/** Innings add in thirds: 5.2 and 1.2 make 7.1. */
const thirds = (n: number) => Math.trunc(n) * 3 + Math.round((n % 1) * 10);

/** A column as printed for a season or one game. */
function one(lines: readonly Line[], col: Col): string | null {
  const said = printed(lines, col.from);
  if (said !== null) return said;
  if (col.pair) {
    const [a, b] = col.pair.map((labels) => printed(lines, labels));
    if (a !== null && b !== null) return `${a}-${b}`;
  }
  return col.ratio ? ratio(count(lines, col.ratio[0]), count(lines, col.ratio[1]), col) : null;
}

/** A column over several games, or null when any of them is missing it. */
function over(games: readonly Line[][], col: Col, averaged: boolean): string | null {
  const all = (labels: Labels | undefined): number[] | null => {
    const found = games.map((lines) => count(lines, labels));
    return found.every((n): n is number => n !== null) ? found : null;
  };
  const sum = (list: number[]) => list.reduce((n, x) => n + x, 0);
  if (col.ratio) {
    const [made, tried] = [all(col.ratio[0]), all(col.ratio[1])];
    return made && tried ? ratio(sum(made), sum(tried), col) : null;
  }
  if (col.pair) {
    const parts = games.map((lines) => one(lines, col)?.match(/^(\d+)[-/](\d+)$/));
    if (!parts.every(Boolean)) return null;
    return `${sum(parts.map((p) => Number(p![1])))}-${sum(parts.map((p) => Number(p![2])))}`;
  }
  const values = all(col.from);
  // A printed rate (GAA, OBP, a hitting percentage) can't be averaged across games.
  if (!values || /%|ERA|WHIP|GAA|OBP|RTG|W-L/.test(col.label)) return null;
  if (col.max) return plain(Math.max(...values));
  if (col.label === "IP") {
    const n = values.reduce((total, ip) => total + thirds(ip), 0);
    return `${Math.floor(n / 3)}.${n % 3}`;
  }
  return averaged ? (sum(values) / values.length).toFixed(1) : plain(sum(values));
}

// -----------------------------------------------------------------------------
// A player's numbers
// -----------------------------------------------------------------------------

type Source = Pick<LivePlayer, "season" | "games" | "lead" | "more"> & { position?: string };
type Built = { rest: (Cell | null)[]; recent: PlayerNumbers["recent"]; table: StatTable | null };

const GAMES_PLAYED: Labels = ["GP", "GAMES", "G"];
/** MP is matches in volleyball, and minutes in basketball. */
const MATCHES_PLAYED: Labels = ["GP", "MP", "GAMES", "G"];

function build(kind: StatKind, player: Source, sport: string): Built {
  const spec = SPECS[kind];
  const season = readSeason(player.season).filter((line) => belongs(line, spec, sport));
  // One game can be several lines (rushing, then receiving). Newest first; a game with no date has no place in the order.
  const byGame = new Map<string, { date: string; lines: Line[] }>();
  for (const game of player.games ?? []) {
    const line = readLine(game.line);
    if (!game.date || !belongs(line, spec, sport)) continue;
    const key = `${game.date}|${game.opponent.toLowerCase()}`;
    const had = byGame.get(key);
    if (had) had.lines.push(line);
    else byGame.set(key, { date: game.date, lines: [line] });
  }
  const games = [...byGame.values()]
    .sort((a, b) => b.date.localeCompare(a.date))
    .map((game) => game.lines)
    .filter((lines) => spec.cols.some((col) => one(lines, col) !== null));

  const played = spec.averaged ? count(season, sport === "volleyball" ? MATCHES_PLAYED : GAMES_PLAYED) : null;
  // Points, rebounds, kills and digs are whole numbers, so a line with a decimal in one is printed per game. (Blocks aren't: volleyball counts halves.)
  const perGame = season.filter((line) => spec.cols.some((col) => col.avg && col.label !== "BLK" && /\.\d/.test(printed([line], col.from) ?? "")));
  const counted = season.filter((line) => !perGame.includes(line));
  const average = (col: Col): string | null => {
    const said = printed(season, col.avg) ?? printed(perGame, col.from);
    if (said !== null) return said;
    const total = count(counted, col.from);
    return total !== null && played ? (total / played).toFixed(1) : null;
  };
  const averages = spec.averaged ? spec.cols.map((col) => (col.avg ? average(col) : one(season, col))) : [];
  // An upload with totals and no games played: the season is its totals, and an average beside them would mislead.
  const averaged = Boolean(spec.averaged) && spec.cols.some((col, i) => col.avg && averages[i] !== null);
  const totals = spec.cols.map((col) => (spec.averaged && !col.avg ? null : one(counted, col)));
  const seasonCells = averaged ? averages : spec.cols.map((col) => one(season, col));

  const last = games.slice(0, spec.recent);
  const showsLast = last.length > 1 && (averaged || !spec.averaged || season.length === 0);
  const lastCells = showsLast ? spec.cols.map((col) => over(last, col, Boolean(spec.averaged))) : [];
  const rows: StatRow[] = [
    { name: "Season", cells: seasonCells },
    { name: `Last ${last.length}`, cells: lastCells },
    { name: "Last game", cells: games.length ? spec.cols.map((col) => one(games[0], col)) : [] },
    { name: "Totals", cells: averaged ? totals : [] },
  ].filter((row) => row.cells.some((cell) => cell !== null));
  const keep = spec.cols.map((_, i) => rows.some((row) => row.cells[i] !== null));
  const table: StatTable | null = rows.length
    ? {
        cols: spec.cols.filter((_, i) => keep[i]).map((col) => ({ label: col.label, scoring: isScoringStat(sport, col.rest ?? col.label) })),
        rows: rows.map((row) => ({ name: row.name, cells: row.cells.filter((_, i) => keep[i]) })),
      }
    : null;

  const rest = spec.cols.slice(0, 3).map((col, i): Cell | null => {
    const value = seasonCells[i];
    const set = value === null ? printed(season, col.set) : null;
    if (set !== null) return { label: col.set![0], value: set };
    return value === null ? null : { label: averaged ? (col.rest ?? col.label) : col.label, value, ...(spec.averaged && !averaged ? { total: true } : {}) };
  });
  return { rest, recent: recent(kind, spec, lastCells, last.length, games), table };
}

function recent(kind: StatKind, spec: Spec, cells: (string | null)[], n: number, games: Line[][]): PlayerNumbers["recent"] {
  const label = `L${n}`;
  const at = (name: string) => cells[spec.cols.findIndex((col) => col.label === name)] ?? null;
  const said = (text: string | null | false): PlayerNumbers["recent"] => (text ? { label, text } : null);
  const join = (parts: (string | null | false)[]) => parts.filter(Boolean).join(" · ");
  switch (kind) {
    case "hoops":
    case "volley":
    case "libero": {
      const three = cells.slice(0, 3);
      // In the order the board's three stats are in; with one missing, each says what it is.
      return said(
        three.length === 3 && three.every((cell) => cell !== null)
          ? three.join(" · ")
          : join(three.map((cell, i) => cell !== null && `${cell} ${spec.cols[i].label}`)),
      );
    }
    case "bat":
      return said(join([at("AVG"), at("RBI") !== null && `${at("RBI")} RBI`]));
    case "pitch": {
      if (!games.length) return null;
      const [ip, k] = [printed(games[0], ["IP"]), printed(games[0], ["K", "SO"])];
      const text = [ip !== null && `${ip} IP`, k !== null && `${k} K`].filter(Boolean).join(", ");
      return text ? { label: "Last", text } : null;
    }
    case "qb":
    case "rush":
    case "rec":
      return said(at("YDS") !== null && `${Math.round(number(at("YDS"))! / n)} yds/g`);
    case "front":
    case "back":
      return said(at("TKL") !== null && `${(number(at("TKL"))! / n).toFixed(1)} tkl/g`);
    case "skater":
      return said(join([at("G") !== null && `${at("G")} G`, at("A") !== null && `${at("A")} A`]));
    case "goalie":
      return said(at("SV%") !== null && `${at("SV%")} SV%`);
    default:
      return null;
  }
}

/** Every section that draws its own columns in a sport: the ones that share a table's numbers (a libero's) too. */
export function everyKind(sport: string): readonly StatKind[] {
  const groups = new Set((KINDS[sport] ?? []).map((kind) => SPECS[kind].group));
  return (Object.keys(SPECS) as StatKind[]).filter((kind) => groups.has(SPECS[kind].group));
}

/** Everything the board shows of a player's numbers, in a section of `kind` (null: a section with no stats of its own). */
export function playerNumbers(player: Source, kind: StatKind | null, sport: string): PlayerNumbers {
  const here = kind ? build(kind, player, sport) : null;
  const tables = here?.table ? [here.table] : [];
  // A defensive back's tackles come with the passes they broke up, whichever of their jobs opened.
  const covers = footballRoles(player.position).some((role) => role.group === "DB");
  for (const other of KINDS[sport] ?? []) {
    if (other === (covers ? "front" : "back")) continue;
    if (kind && (other === kind || SPECS[other].group === SPECS[kind].group)) continue;
    const built = build(other, player, sport).table;
    if (built) tables.push(built);
  }
  const has = here?.rest.some(Boolean) ?? false;
  if (tables.length === 0) {
    const cells: LiveStat[] = [...player.lead, ...player.more];
    if (cells.length)
      tables.push({
        cols: cells.map((cell) => ({ label: cell.label, scoring: Boolean(cell.scoring) })),
        rows: [{ name: "Season", cells: cells.map((cell) => cell.value) }],
      });
  }
  return {
    rest: here?.rest ?? [],
    recent: here?.recent ?? null,
    tables,
    other:
      has || player.lead.length === 0
        ? null
        : player.lead
            .slice(0, 3)
            .map((cell) => `${cell.value} ${cell.label}`)
            .join(" · "),
  };
}

/** What a team's stats add up to: a season's count, or a rate from the counts behind it. */
type Total = { label: string; kind: StatKind; of: Labels } | { label: string; kind: StatKind; made: Labels; tried: Labels; places: number; times: number };

const TOTALS: Record<string, readonly Total[]> = {
  football: [
    { label: "Passing yards", kind: "qb", of: YDS },
    { label: "Rushing yards", kind: "rush", of: YDS },
    { label: "Sacks", kind: "front", of: ["SCK", "SACKS", "SACK", "SK"] },
    { label: "Interceptions made", kind: "front", of: ["INT", "INTS"] },
  ],
  basketball: [
    { label: "FG%", kind: "hoops", made: FGM, tried: FGA, places: 1, times: 100 },
    { label: "3P%", kind: "hoops", made: ["3PM", "3FGM", "3PTM"], tried: ["3PA", "3FGA", "3PTA"], places: 1, times: 100 },
    { label: "FT%", kind: "hoops", made: ["FTM"], tried: ["FTA"], places: 1, times: 100 },
  ],
  baseball: [
    { label: "Batting average", kind: "bat", made: H, tried: AB, places: 3, times: 1 },
    { label: "Home runs", kind: "bat", of: ["HR"] },
    { label: "Stolen bases", kind: "bat", of: ["SB"] },
  ],
  volleyball: [
    { label: "Kills", kind: "volley", of: ["K", "KILLS"] },
    { label: "Aces", kind: "volley", of: ["SA", "ACE", "ACES"] },
    { label: "Digs", kind: "volley", of: ["D", "DIG", "DIGS"] },
  ],
  ice_hockey: [
    { label: "Shots", kind: "skater", of: ["SOG", "S", "SHOTS"] },
    { label: "Penalty minutes", kind: "skater", of: ["PIM"] },
  ],
};
TOTALS.softball = TOTALS.baseball;

/**
 * A team's season added up from its players' (Jed, Dec 30: a "comparison on
 * stats you know"). Only counts are added, never averages, and a rate needs
 * both its counts from everyone it counts: one player's attempts missing
 * leaves the rate out.
 */
export function teamTotals(players: readonly Pick<LivePlayer, "season">[], sport: string): [string, string][] {
  return (TOTALS[sport] ?? []).flatMap((total): [string, string][] => {
    const spec = SPECS[total.kind];
    const lines = players.map((player) => readSeason(player.season).filter((line) => belongs(line, spec, sport)));
    const add = (labels: Labels) => {
      const found = lines.map((own) => count(own, labels));
      return {
        found,
        sum: found.reduce<number>((n, x) => n + (x ?? 0), 0),
        any: found.some((n) => n !== null),
        whole: found.every((n) => n === null || Number.isInteger(n * 2)),
      };
    };
    if ("of" in total) {
      const { sum, any, whole } = add(total.of);
      // Halves are shared sacks. Anything finer is an average printed under a count's name.
      return any && whole ? [[total.label, sum.toLocaleString("en-US")]] : [];
    }
    const [made, tried] = [add(total.made), add(total.tried)];
    const matched = made.found.every((n, i) => (n === null) === (tried.found[i] === null));
    if (!matched || !made.whole || !tried.whole || !tried.sum) return [];
    return [[total.label, decimals((made.sum / tried.sum) * total.times, total.places)]];
  });
}

/** TUNING: the most letters two tied leaders' names take on one line. */
export const TIED_NAMES = 18;

/**
 * The team's best in the stats a sport leads with: "Points", "Bell 21.0". Everyone with the stat counts, so the only passer
 * leads in passing and a tie names both: a row that's there for one team and not the other reads as a mistake (Jed, Dec 30).
 */
export function leaders(players: readonly LivePlayer[], sport: string): [string, string][] {
  return (LEADERS[sport] ?? []).flatMap(([name, kind, i]) => {
    const all = players
      .map((player) => ({ player, cell: build(kind, player, sport).rest[i] }))
      .flatMap(({ player, cell }) => {
        const n = number(cell?.value ?? null);
        return n ? [{ last: player.last, value: cell!.value, n, unit: `${cell!.label}${cell!.total ? " total" : ""}` }] : [];
      });
    // A total, a per-match average and a per-set one can't be ranked together: whichever most of the team has, an average when it's even.
    const count = (unit: string) => all.filter((row) => row.unit === unit).length;
    const [unit] = [...new Set(all.map((row) => row.unit))].sort((a, b) => count(b) - count(a) || Number(a.endsWith(" total")) - Number(b.endsWith(" total")));
    const ranked = all.filter((row) => row.unit === unit).sort((a, b) => b.n - a.n);
    const best = ranked.filter((row) => row.n === ranked[0].n);
    if (!best.length) return [];
    const named = best.map((row) => row.last).join(", ");
    // A side column holds two short surnames, not two long ones.
    const who = best.length > 2 || (best.length > 1 && named.length > TIED_NAMES) ? `${best.length} tied at` : named;
    return [[name, `${who} ${best[0].value}`] as [string, string]];
  });
}

const LEADERS: Record<string, [string, StatKind, number][]> = {
  basketball: [
    ["Points", "hoops", 0],
    ["Rebounds", "hoops", 1],
    ["Assists", "hoops", 2],
  ],
  baseball: [
    ["Home runs", "bat", 1],
    ["RBI", "bat", 2],
    ["Strikeouts", "pitch", 2],
  ],
  football: [
    ["Passing", "qb", 1],
    ["Rush", "rush", 1],
    ["Rec", "rec", 1],
    ["Tkl", "front", 0],
    ["Sacks", "front", 2],
  ],
  volleyball: [
    ["Kills", "volley", 0],
    ["Digs", "volley", 1],
    ["Blocks", "volley", 2],
  ],
  ice_hockey: [
    ["Goals", "skater", 0],
    ["Assists", "skater", 1],
    ["Points", "skater", 2],
  ],
};
LEADERS.softball = LEADERS.baseball;
