import { TEMPLATE_SPORTS } from "@/lib/live/sports";
import { MARKS, type Mark } from "./contents";

// =============================================================================
// An uploaded board's saved layout (Jed, Dec 26: "This literally needs to be
// their board on the screen"). A page is a small tree: rows and columns of
// blocks, each block one part of a spotting board (a team's bar, storylines,
// team info, a group of players, a roster by number, a field). Which players a
// group holds is said by what they play, never by name, so one layout draws any
// two teams. compose.ts makes it from what the upload read; plan.ts and fit.ts
// draw it.
//
// Layout only (TECH_RULES 3): never a name, a number or a team's color.
// Boards saved before Dec 27, 2026 have no `v` and keep lib/live/template.ts.
// =============================================================================

/** Which team a block is about: the away and home teams, or in football the offense and the defense on the tab that's up. */
export type Team = "a" | "b";
export type Whose = Team | "both";

export const FACTS = [
  "coach",
  "staff",
  "stats",
  "quarters",
  "results",
  "last",
  "next",
  "upcoming",
  "leaders",
  "starters",
  "notes",
  "schedule",
  "other",
  "rest",
] as const;
/** One kind of team info. "rest": whatever else the team has that no other block shows. */
export type Fact = (typeof FACTS)[number];
/** The next two games are in each team's name bar, never a box (Jed, Dec 30). Boards saved before that still name one. */
export const inNameBar = (fact: string): fact is "next" | "upcoming" => fact === "next" || fact === "upcoming";

export const BIO = ["position", "year", "height", "weight", "home", "from", "hands"] as const;
export type BioPart = (typeof BIO)[number];

const SHAPES = ["box", "row", "name"] as const;
const FORMS = ["strip", "columns", "grid", "list", "line"] as const;
const PLACES = ["under", "beside", "before"] as const;
const SECONDS = ["totals", "last", "year", "career"] as const;
const FLOWS = ["across", "down"] as const;
const ORDERS = ["start", "number"] as const;

export type Face = {
  /** box: name over stats over notes. row: all on one line. name: number and last name only (linemen). */
  shape: (typeof SHAPES)[number];
  /** The stat labels in the board's order; none: the ones that matter for the position. */
  stats: string[];
  /** strip: numbers over labels. columns: under one header. grid: label and number pairs. list: stacked. line: "148 car, 811 yds". */
  form: (typeof FORMS)[number];
  /** Where the stats sit from the name. */
  at: (typeof PLACES)[number];
  /** A second line under the stats. */
  second: (typeof SECONDS)[number] | null;
  bio: BioPart[];
  /** The bio is a bar across the top of the player. */
  bar: boolean;
  /** The whole row is one line of text: "5 Cam OSTROWSKI G Jr., 5.1 pts, 1.6 reb". */
  slim: boolean;
  /** How many notes show at rest, room allowing. An open player shows them all. */
  notes: number;
  /** The last game leads the notes. */
  last: boolean;
  /** Boxes the paper leaves empty to write in ("PTS", "FOULS"): real stats on screen, blank when it's printed. */
  blanks: string[];
};

export type Block =
  | { is: "team"; of: Team; shows: ("record" | "league" | "coach" | "next" | "streak" | "unit")[] }
  | { is: "stories"; of: Whose; title: string | null }
  | { is: "matchup"; title: string | null }
  /** `as`: headed boxes, one bordered line, small number boxes, or a plain table. */
  | { is: "facts"; of: Whose; shows: Fact[]; as: "cards" | "line" | "chips" }
  | {
      is: "players";
      of: Team;
      title: string | null;
      /** What they play (who.ts). The first group that wants a player gets them. */
      who: string[];
      /** How many show in full. The rest are a number and name under the group. */
      top: number;
      across: number;
      flow: (typeof FLOWS)[number];
      order: (typeof ORDERS)[number];
      /** A formation: one box a spot, left to right, its backups in the band over it. */
      spots: string[] | null;
      face: Face;
    }
  | { is: "field"; of: Team }
  | { is: "list"; of: Team; title: string | null }
  /** Everyone no group took. Always there: nobody on the roster goes missing. */
  | { is: "bench"; of: Team; title: string | null };

/** `size`: this part's share of its row's width or its column's height. */
export type Area = { size: number } & ({ rows: Area[] } | { cols: Area[] } | { block: Block });

const NUMBERS = ["plain", "block", "box", "circle", "cell"] as const;
export const FIRSTS = ["above", "before", "after", "with", "none"] as const;

export type Look = {
  /** The number: plain, in a solid block, in an outlined box, in a circle, or in a cell of its own with the position under it. */
  number: (typeof NUMBERS)[number];
  name: "condensed" | "wide" | "plain";
  caps: boolean;
  /** The last name in the team's color. */
  tinted: boolean;
  /** The first name: over the last, before it, after it, as big as it ("with": JADEN MOREAU), or left out. */
  first: (typeof FIRSTS)[number];
  lines: "thin" | "heavy" | "team";
  corners: "square" | "round";
  /** Starters on a gray ground. */
  shade: boolean;
  /** No gaps between rows: a table. */
  joined: boolean;
  /** How the announcer marks a lead word ("Last game"), for the ones we write ourselves. Null: bold. */
  mark: Mark | null;
  /** What color pen each line is in on a board that keeps them apart: the season in blue, the last game in red. Null: the usual. */
  inks: { season: Ink | null; second: Ink | null; last: Ink | null };
};
export const INKS = ["ink-red", "ink-blue", "ink-green", "ink-orange", "ink-purple"] as const;
export type Ink = (typeof INKS)[number];

/** `only`: exactly these boxes, as the announcer put them. Nothing they took off, or never asked for, is put back. `spares`: empty spots among the players still take team stats and results, as before the change. */
export type BoardLayout = { v: 2; sport: string; page: Area; look: Look; only?: true; spares?: true };

// -----------------------------------------------------------------------------
// Reading one back (the saved row, the save action): anything that isn't one of
// the choices above is repaired where the answer is plain, and refused where
// it isn't.
// -----------------------------------------------------------------------------

/** What the column holds, as JSON (0062 checks a little over it). */
export const MAX_LAYOUT_BYTES = 16_000;
const MAX_DEPTH = 12;
const MAX_BLOCKS = 48;
export const MAX_STATS = 16;
export const MAX_ACROSS = 6;
export const STAT_LABEL = /^[A-Za-z0-9%/+#.() -]{1,14}$/;
/** What a player plays, as a layout says it: "QB", "LINE1", "START". */
const ROLE = /^[A-Z0-9]{1,8}$/;

const rec = (value: unknown): Record<string, unknown> | null =>
  typeof value === "object" && value !== null && !Array.isArray(value) ? (value as Record<string, unknown>) : null;
const list = (value: unknown): unknown[] => (Array.isArray(value) ? value : []);
const one = <T extends string>(value: unknown, choices: readonly T[], otherwise: T): T =>
  (choices as readonly unknown[]).includes(value) ? (value as T) : otherwise;
const some = <T extends string>(value: unknown, choices: readonly T[]): T[] => [
  ...new Set(list(value).filter((v): v is T => (choices as readonly unknown[]).includes(v))),
];
const whole = (value: unknown, least: number, most: number, otherwise: number) =>
  typeof value === "number" && Number.isFinite(value) ? Math.min(most, Math.max(least, Math.round(value))) : otherwise;
/** A heading the board printed: words, never markup. Null when there's none. */
export const cleanTitle = (value: unknown): string | null =>
  typeof value === "string"
    ? value
        .replace(/[^\p{L}\p{N} &/,.'()+:-]+/gu, " ")
        .replace(/\s+/g, " ")
        .trim()
        .slice(0, 36)
        .trim() || null
    : null;

export function cleanStats(value: unknown): string[] {
  const seen = new Set<string>();
  return list(value)
    .filter((s): s is string => typeof s === "string")
    .map((s) => s.trim())
    .filter((s) => STAT_LABEL.test(s) && (/[A-Za-z%]/.test(s) || s === "+/-") && !seen.has(s.toUpperCase()) && Boolean(seen.add(s.toUpperCase())))
    .slice(0, MAX_STATS);
}

const roles = (value: unknown, most: number) =>
  list(value)
    .map((v) => (typeof v === "string" ? v.trim().toUpperCase() : ""))
    .filter((v) => ROLE.test(v))
    .slice(0, most);

export function cleanFace(raw: unknown): Face {
  const r = rec(raw) ?? {};
  return {
    shape: one(r.shape, SHAPES, "box"),
    stats: cleanStats(r.stats),
    form: one(r.form, FORMS, "strip"),
    at: one(r.at, PLACES, "under"),
    second: (SECONDS as readonly unknown[]).includes(r.second) ? (r.second as Face["second"]) : null,
    bio: some(r.bio, BIO),
    bar: r.bar === true,
    slim: r.slim === true,
    notes: whole(r.notes, 0, 9, 2),
    last: r.last === true,
    blanks: cleanStats(r.blanks).slice(0, 8),
  };
}

function cleanBlock(raw: unknown): Block | null {
  const r = rec(raw);
  if (!r) return null;
  const of = one(r.of, ["a", "b"] as const, "a");
  const whose = one(r.of, ["a", "b", "both"] as const, "both");
  const title = cleanTitle(r.title);
  switch (r.is) {
    case "team":
      return { is: "team", of, shows: some(r.shows, ["record", "league", "coach", "next", "streak", "unit"] as const) };
    case "stories":
      return { is: "stories", of: whose, title };
    case "matchup":
      return { is: "matchup", title };
    case "facts": {
      const shows = some(r.shows, FACTS).filter((fact) => !inNameBar(fact));
      return shows.length ? { is: "facts", of: whose, shows, as: one(r.as, ["cards", "line", "chips"] as const, "cards") } : null;
    }
    case "players": {
      const who = [...new Set(roles(r.who, 16))];
      const spots = roles(r.spots, 9);
      if (!who.length && !spots.length) return null;
      return {
        is: "players",
        of,
        title,
        who: who.length ? who : [...new Set(spots)],
        top: whole(r.top, 1, 40, 12),
        across: spots.length || whole(r.across, 1, MAX_ACROSS, 2),
        flow: one(r.flow, FLOWS, "across"),
        order: one(r.order, ORDERS, "start"),
        spots: spots.length ? spots : null,
        face: cleanFace(r.face),
      };
    }
    case "field":
      return { is: "field", of };
    case "list":
      return { is: "list", of, title };
    case "bench":
      return { is: "bench", of, title };
    default:
      return null;
  }
}

/**
 * A blank template (Jed, Dec 29: boxes and lines with only a "#" to write on)
 * names no stats, so its bare lines read as a number and a name. They're lines
 * of text to fill in: number, name and stats. Football's linemen stay names.
 */
export function fillBlank(layout: BoardLayout): BoardLayout {
  const groups = blocksOf(layout.page).flatMap((b) => (b.is === "players" ? [b] : []));
  const bare = (b: (typeof groups)[number]) => b.face.shape === "name" && !b.who.every((code) => code === "OL" || code === "LS");
  if (groups.some((b) => b.face.stats.length) || !groups.some(bare)) return layout;
  const fill = (area: Area): Area => {
    if ("rows" in area) return { ...area, rows: area.rows.map(fill) };
    if ("cols" in area) return { ...area, cols: area.cols.map(fill) };
    const { block } = area;
    if (block.is !== "players" || !bare(block)) return area;
    // Several across are boxes; one under another are lines.
    const face: Face =
      block.across > 2 || block.spots
        ? { ...block.face, shape: "box", form: "strip", at: "under" }
        : { ...block.face, shape: "row", form: "line", at: "beside", bar: false, slim: true };
    return { ...area, block: { ...block, face } };
  };
  return { ...layout, page: fill(layout.page) };
}

export const blocksOf = (area: Area): Block[] => ("block" in area ? [area.block] : ("rows" in area ? area.rows : area.cols).flatMap(blocksOf));

export function cleanLook(raw: unknown): Look {
  const r = rec(raw) ?? {};
  const inks = rec(r.inks) ?? {};
  const ink = (value: unknown) => ((INKS as readonly unknown[]).includes(value) ? (value as Ink) : null);
  return {
    number: one(r.number, NUMBERS, "plain"),
    name: one(r.name, ["condensed", "wide", "plain"] as const, "condensed"),
    caps: r.caps !== false,
    tinted: r.tinted === true,
    first: one(r.first, FIRSTS, "above"),
    lines: one(r.lines, ["thin", "heavy", "team"] as const, "thin"),
    corners: one(r.corners, ["square", "round"] as const, "square"),
    shade: r.shade === true,
    joined: r.joined === true,
    mark: (MARKS as readonly unknown[]).includes(r.mark) ? (r.mark as Mark) : null,
    inks: { season: ink(inks.season), second: ink(inks.second), last: ink(inks.last) },
  };
}

/**
 * A clean layout, or null when it isn't one. Repaired: unknown choices take the
 * usual one, empty rows and columns go. Refused: no sport, no players for one
 * of the teams, or more than the column holds. What every board must have (each
 * team's bar, storylines, everyone who's left) is put back when it's missing.
 * A box for the next games goes, and they move up to the name bar.
 */
export function cleanLayout(raw: unknown): BoardLayout | null {
  const r = rec(raw);
  if (!r || r.v !== 2 || !(TEMPLATE_SPORTS as readonly unknown[]).includes(r.sport)) return null;
  let blocks = 0;
  /** Whose next games a box used to show: they go in the name bar. */
  const next = new Set<Whose>();
  const area = (value: unknown, depth: number): Area | null => {
    const v = rec(value);
    if (!v || depth > MAX_DEPTH) return null;
    const size = typeof v.size === "number" && Number.isFinite(v.size) ? Math.min(24, Math.max(0.2, Math.round(v.size * 100) / 100)) : 1;
    if (v.block !== undefined) {
      const block = cleanBlock(v.block);
      const was = rec(v.block);
      if (was?.is === "facts" && some(was.shows, FACTS).some(inNameBar)) next.add(one(was.of, ["a", "b", "both"] as const, "both"));
      return block && ++blocks <= MAX_BLOCKS ? { size, block } : null;
    }
    const dir = Array.isArray(v.rows) ? "rows" : Array.isArray(v.cols) ? "cols" : null;
    if (!dir) return null;
    const parts = list(v[dir]).flatMap((part) => area(part, depth + 1) ?? []);
    if (!parts.length) return null;
    return parts.length === 1 ? { ...parts[0], size } : dir === "rows" ? { size, rows: parts } : { size, cols: parts };
  };
  const page = area(r.page, 0);
  if (!page) return null;
  const all = blocksOf(page);
  if (!(["a", "b"] as const).every((team) => all.some((b) => (b.is === "players" || b.is === "bench") && b.of === team))) return null;
  const only = r.only === true;
  const layout: BoardLayout = {
    v: 2,
    sport: r.sport as string,
    page: withNext(complete(page, only), next),
    look: cleanLook(r.look),
    ...(only ? { only, ...(r.spares === true ? { spares: true } : {}) } : {}),
  };
  return JSON.stringify(layout).length <= MAX_LAYOUT_BYTES ? layout : null;
}

/** Which team a block is only about. */
const teamOf = (block: Block): Team | null => ("of" in block && block.of !== "both" ? block.of : null);
const holds = (area: Area, team: Team) => blocksOf(area).some((b) => teamOf(b) === team && (b.is === "players" || b.is === "list" || b.is === "bench"));
const alone = (block: Block): Area => ({ size: 1, block });

/** Adds a block above or below everything that's one team's: in the smallest part of the page that holds all their players. */
function beside(area: Area, team: Team, block: Block, where: "above" | "below"): Area {
  const around = (a: Area): Area => {
    const inner = { ...a, size: 1 };
    const parts = "rows" in a ? a.rows : [inner];
    return { size: a.size, rows: where === "above" ? [alone(block), ...parts] : [...parts, alone(block)] };
  };
  if ("block" in area) return around(area);
  const parts = "rows" in area ? area.rows : area.cols;
  const mine = parts.filter((part) => holds(part, team));
  const theirs = parts.some((part) => holds(part, team === "a" ? "b" : "a"));
  // One part has all of them, and it shares the page with the other team: go in there.
  if (mine.length === 1 && theirs) {
    const next = parts.map((part) => (part === mine[0] ? beside(part, team, block, where) : part));
    return "rows" in area ? { size: area.size, rows: next } : { size: area.size, cols: next };
  }
  return around(area);
}

/**
 * Puts back what every board has: each team's bar, everyone who's left at the
 * end of their team, storylines (one rail for each team, down its own side, when there's no place
 * for them) and, under those, whatever team info no other block shows.
 */
function complete(page: Area, only: boolean): Area {
  let out = page;
  for (const team of ["a", "b"] as const) {
    if (!blocksOf(out).some((b) => b.is === "bench" && b.of === team)) out = beside(out, team, { is: "bench", of: team, title: null }, "below");
    if (!blocksOf(out).some((b) => b.is === "team" && b.of === team)) out = beside(out, team, { is: "team", of: team, shows: ["record", "league"] }, "above");
  }
  if (only) return out;
  const told = blocksOf(out).flatMap((b) => (b.is === "stories" ? [b.of] : []));
  const rest = (of: Whose): Area => alone({ is: "facts", of, shows: ["rest"], as: "cards" });
  if (!told.includes("both") && !(told.includes("a") && told.includes("b"))) {
    // One down each side, a team's own (Jed, Dec 27).
    const rail = (of: Team, under: Area): Area => ({ size: 0.42, rows: [alone({ is: "stories", of, title: null }), under] });
    return { size: 1, cols: [rail("a", alone({ is: "matchup", title: null })), { ...out, size: 2 }, rail("b", rest("both"))] };
  }
  const facts = blocksOf(out).filter((b) => b.is === "facts");
  if (facts.some((b) => b.shows.includes("rest"))) return out;
  // With the team info the board already has: what both share, or the last box of each team's.
  const last = (of: Whose) => facts.findLast((b) => b.of === of);
  const ends = last("both") ? [last("both")!] : last("a") && last("b") ? [last("a")!, last("b")!] : [];
  if (ends.length) return change(out, (b) => (b.is === "facts" && ends.includes(b) ? { ...b, shows: [...b.shows, "rest"] } : b));
  // Else each team's under its own storylines, so the two halves stay the same.
  if (told.includes("both")) return after(out, (b) => b.is === "stories", rest("both"))[0];
  return (["a", "b"] as const).reduce((made, of) => after(made, (b) => b.is === "stories" && b.of === of, rest(of))[0], out);
}

/** "Next:" in the name bar of every team whose next games had a box, or would be in the one for everything else. */
function withNext(page: Area, asked: ReadonlySet<Whose>): Area {
  const has = new Set<Whose>([...asked, ...blocksOf(page).flatMap((b) => (b.is === "facts" && b.shows.includes("rest") ? [b.of] : []))]);
  return change(page, (b) => (b.is === "team" && !b.shows.includes("next") && (has.has("both") || has.has(b.of)) ? { ...b, shows: [...b.shows, "next"] } : b));
}

const change = (area: Area, to: (block: Block) => Block): Area =>
  "block" in area
    ? { ...area, block: to(area.block) }
    : "rows" in area
      ? { size: area.size, rows: area.rows.map((part) => change(part, to)) }
      : { size: area.size, cols: area.cols.map((part) => change(part, to)) };

/** Adds a part right under the first block that fits. */
function after(area: Area, fits: (block: Block) => boolean, added: Area): [Area, boolean] {
  if ("block" in area) return fits(area.block) ? [{ size: area.size, rows: [{ ...area, size: 1 }, added] }, true] : [area, false];
  let done = false;
  const parts = ("rows" in area ? area.rows : area.cols).map((part) => {
    if (done) return part;
    const [next, found] = after(part, fits, added);
    done = found;
    return next;
  });
  return ["rows" in area ? { size: area.size, rows: parts } : { size: area.size, cols: parts }, done];
}
