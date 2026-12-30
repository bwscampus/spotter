import { TEMPLATE_SPORTS } from "@/lib/live/sports";
import { MARKS } from "./contents";
import {
  BIO,
  blocksOf,
  cleanFace,
  cleanLayout,
  cleanLook,
  cleanStats,
  cleanTitle,
  type Area,
  type BioPart,
  type Block,
  type BoardLayout,
  type Face,
  type Fact,
  type Look,
  type Team,
} from "./layout";

// =============================================================================
// From what a board looks like, said flat, to the saved layout. The upload's
// read answers with BoardFacts: a list of the parts on the page, each with the
// row and column it's in. A list is something a model says the same way every
// time; the tree (layout.ts) is built here, by rule, so the same board always
// comes out the same. The designs in presets.ts are written in it too.
//
// Repairs, never guesses: a football board with only an offense gets a defense
// in the same style, a part with no players in it is left out, and separated
// positions are always named (Jed, Dec 26).
// =============================================================================

export const PARTS = [
  "players",
  "backups",
  "roster",
  "field",
  "storylines",
  "matchup",
  "coach",
  "staff",
  "stats",
  "quarters",
  "results",
  "last",
  "next",
  "upcoming",
  "schedule",
  "leaders",
  "starters",
  "notes",
  "other",
] as const;
export type PartKind = (typeof PARTS)[number];

/** One part of the page, inside one team's half (or football's offense or defense). */
export type Part = {
  has: PartKind;
  /** Football: which unit's page. Null: both teams' halves are laid out the same. */
  unit: "offense" | "defense" | null;
  /** Which row of the half it's in, from the top, and which place in that row, from the left. Two with the same row and place stack. */
  row: number;
  col: number;
  /** Its share of the row's width. */
  width: number;
  title: string | null;
  who: string[];
  /** How many of them get a full box or row. The rest are backups. */
  shown: number;
  across: number;
  /** Fills down a column before going across. */
  down: boolean;
  byNumber: boolean;
  spots: string[];
  /** "line": each player is one line of text. */
  shape: Face["shape"] | "line" | null;
  form: Face["form"] | null;
  at: Face["at"] | null;
  /** Their bio in a bar across the top, when this part differs from the rest. */
  bar: boolean | null;
  stats: string[];
};

/** How wide the storylines are, next to the rest of the board. */
export const STORY_SIZES = ["usual", "bigger", "biggest"] as const;
export type StorySize = (typeof STORY_SIZES)[number];
export const WIDER: Record<StorySize, number> = { usual: 1, bigger: 1.4, biggest: 1.9 };

export type BoardFacts = {
  sport: string;
  /** Where the two teams (or football's two units) are from each other. */
  teams: "beside" | "stacked" | "b over a";
  /** A column or band both teams share, with its parts in order. */
  shared: { at: "left" | "right" | "middle" | "top" | "bottom"; has: PartKind[]; width?: number }[];
  /** What a team's bar says besides its name. */
  bar: Extract<Block, { is: "team" }>["shows"];
  parts: Part[];
  /** What a player shows, unless their part says otherwise. */
  player: Partial<Face>;
  look: Partial<Look>;
  /** When the announcer asked for more storylines room (Jed, Dec 28: "just give general stuff"). */
  storySize?: StorySize;
  /** Each team's storylines down its own side though the teams are stacked: the top team's on the left. The rest of that shared column goes under the right one's. */
  rails?: true;
  /** Exactly these parts: nothing else the teams have is added (layout.ts). */
  only?: true;
};

const FACT: Partial<Record<PartKind, Fact>> = {
  coach: "coach",
  staff: "staff",
  stats: "stats",
  quarters: "quarters",
  results: "results",
  last: "last",
  next: "next",
  upcoming: "upcoming",
  schedule: "schedule",
  leaders: "leaders",
  starters: "starters",
  notes: "notes",
  other: "other",
};

/** What a shared column takes beside the teams, whose own part is 1 each, when the read didn't say. */
const SIDE_COLUMN = 0.38;
/** A team's storylines down the outside of the page, and both teams' next to each other between them (Jed, Dec 27: storylines are the focus). */
const STORY_RAIL = 0.42;
const STORY_MIDDLE = 0.9;
const MIDDLE = 0.42;

const area = (block: Block, size = 1): Area => ({ size, block });
const stack = (rows: Area[], size = 1): Area => (rows.length === 1 ? { ...rows[0], size } : { size, rows });
const line = (cols: Area[], size = 1): Area => (cols.length === 1 ? { ...cols[0], size } : { size, cols });

/** Neighboring team info in one part of the page is one block: "coach, last game, next game". */
function sharedColumn(has: readonly PartKind[], of: Team | "both", wide: boolean): Area[] {
  // Both teams' rosters by number, next to each other.
  if (has.includes("roster")) {
    const rosters = line([area({ is: "list", of: "a", title: null }), area({ is: "list", of: "b", title: null })], 4);
    const rest = has.filter((kind) => kind !== "roster");
    return rest.length ? [...sharedColumn(rest, of, wide), rosters] : [rosters];
  }
  const out: Block[] = [];
  for (const kind of has) {
    const fact = FACT[kind];
    const last = out.at(-1);
    if (fact) {
      if (last?.is === "facts") last.shows = [...new Set([...last.shows, fact])];
      else out.push({ is: "facts", of, shows: [fact], as: "cards" });
    } else if (kind === "storylines" && of !== "both") out.push({ is: "stories", of, title: null });
    else if (kind === "matchup" && of === "both") out.push({ is: "matchup", title: null });
  }
  return wide ? [line(out.map((block) => area(block)))] : out.map((block) => area(block));
}

/** One team's half: its bar, then the rows of parts, with a roster by number down its side. */
function half(team: Team, all: readonly Part[], facts: BoardFacts): Area {
  const roster = all.find((p) => p.has === "roster");
  const parts = all.filter((p) => p.has !== "roster");
  const rows = new Map<number, Map<number, Part[]>>();
  for (const part of parts) {
    const row = rows.get(part.row) ?? rows.set(part.row, new Map()).get(part.row)!;
    row.set(part.col, [...(row.get(part.col) ?? []), part]);
  }
  const block = (part: Part): Block | null => {
    const fact = FACT[part.has];
    if (fact) return { is: "facts", of: team, shows: [fact], as: "cards" };
    switch (part.has) {
      case "players":
        return part.who.length || part.spots.length
          ? {
              is: "players",
              of: team,
              title: part.title,
              who: part.who.length ? part.who : [...new Set(part.spots)],
              top: part.shown,
              across: part.across,
              flow: part.down ? "down" : "across",
              order: part.byNumber ? "number" : "start",
              spots: part.spots.length ? part.spots : null,
              face: cleanFace({
                ...facts.player,
                ...(part.shape === "line" ? { shape: "row", form: "line", at: "beside", bar: false, slim: true } : part.shape ? { shape: part.shape } : {}),
                ...(part.form && part.shape !== "line" ? { form: part.form } : {}),
                ...(part.at && part.shape !== "line" ? { at: part.at } : {}),
                ...(part.bar === null ? {} : { bar: part.bar }),
                ...(part.stats.length || part.shape === "name" ? { stats: part.stats } : {}),
              }),
            }
          : null;
      case "backups":
        return { is: "bench", of: team, title: part.title };
      case "roster":
        return { is: "list", of: team, title: part.title };
      case "field":
        return { is: "field", of: team };
      case "storylines":
        return { is: "stories", of: team, title: part.title };
      default:
        return null;
    }
  };
  const lines = [...rows.entries()]
    .sort(([a], [b]) => a - b)
    .flatMap(([, cols]) => {
      const made = [...cols.entries()]
        .sort(([a], [b]) => a - b)
        .flatMap(([, stacked]) => {
          const blocks = merge(stacked.flatMap((part) => block(part) ?? []));
          return blocks.length
            ? [
                stack(
                  blocks.map((b) => area(b)),
                  Math.max(...stacked.map((p) => p.width)),
                ),
              ]
            : [];
        });
      return made.length ? [line(joinFacts(made))] : [];
    });
  const main = stack([area({ is: "team", of: team, shows: facts.bar }), ...lines]);
  if (!roster) return main;
  const list = area({ is: "list", of: team, title: roster.title }, 0.2);
  // On the side of the page it was on: before the first column of parts, or after the last.
  return roster.col <= Math.min(...parts.map((p) => p.col)) && roster.row === 0 ? line([list, main]) : line([main, list]);
}

/** Stacked team info of one team is one block. */
function merge(blocks: Block[]): Block[] {
  return blocks.reduce<Block[]>((out, block) => {
    const last = out.at(-1);
    if (last?.is === "facts" && block.is === "facts") return [...out.slice(0, -1), { ...last, shows: [...new Set([...last.shows, ...block.shows])] }];
    return [...out, block];
  }, []);
}

/** A row that's nothing but team info (coach, last game, next game along the bottom) is one bordered line, as boards print it. */
function joinFacts(cols: Area[]): Area[] {
  const blocks = cols.map((col) => ("block" in col && col.block.is === "facts" ? col.block : null));
  if (!blocks.every((b) => b !== null)) return cols;
  const shows = [...new Set(blocks.flatMap((b) => b.shows))];
  const small = shows.every((s) => ["coach", "last", "next", "upcoming", "starters"].includes(s));
  const [first] = blocks;
  return [area({ ...first, shows, as: small ? "line" : shows.length === 1 && shows[0] === "stats" ? "chips" : "cards" })];
}

const OTHER: Record<"offense" | "defense", Pick<Part, "who" | "title" | "shown" | "across" | "spots" | "shape" | "stats">[]> = {
  offense: [
    { who: ["QB"], title: "Quarterbacks", shown: 2, across: 2, spots: [], shape: null, stats: ["C-A", "YDS", "TD", "INT"] },
    { who: ["RB", "FB"], title: "Running backs", shown: 3, across: 3, spots: [], shape: null, stats: ["CAR", "YDS", "TD", "AVG"] },
    { who: ["WR"], title: "Receivers", shown: 4, across: 4, spots: [], shape: null, stats: ["REC", "YDS", "TD", "AVG"] },
    { who: ["TE"], title: "Tight ends", shown: 2, across: 2, spots: [], shape: null, stats: ["REC", "YDS", "TD", "AVG"] },
    { who: ["OL"], title: "Offensive line", shown: 5, across: 5, spots: ["LT", "LG", "C", "RG", "RT"], shape: "name", stats: [] },
    { who: ["K"], title: "Kickers", shown: 1, across: 1, spots: [], shape: null, stats: ["FG", "LONG", "XP"] },
    { who: ["P"], title: "Punters", shown: 1, across: 1, spots: [], shape: null, stats: ["PUNTS", "AVG", "LONG"] },
  ],
  defense: [
    { who: ["DL"], title: "Defensive line", shown: 4, across: 4, spots: [], shape: null, stats: ["TKL", "TFL", "SCK", "FF"] },
    { who: ["LB"], title: "Linebackers", shown: 4, across: 4, spots: [], shape: null, stats: ["TKL", "TFL", "SCK", "INT"] },
    { who: ["DB"], title: "Secondary", shown: 4, across: 4, spots: [], shape: null, stats: ["TKL", "INT", "PBU", "TFL"] },
  ],
};
/** Which rows a unit we lay out ourselves uses: the backs, the receivers, the line, then kickers. */
const ROWS: Record<"offense" | "defense", number[]> = { offense: [0, 0, 1, 2, 3, 2, 2], defense: [0, 1, 2] };

function otherUnit(unit: "offense" | "defense", like: readonly Part[]): Part[] {
  // Rows stay rows: a board of one line a player gets the same for its other unit.
  const shape = like.filter((p) => p.has === "players" && p.shape !== "name").every((p) => p.shape === "row" || p.shape === "line") ? "row" : null;
  const row = shape === "row";
  return OTHER[unit].map((part, i) => ({
    ...PART,
    ...part,
    has: "players",
    unit,
    row: row ? i : ROWS[unit][i],
    col: i,
    width: part.across,
    across: row && part.shape !== "name" ? 1 : part.across,
    shape: part.shape ?? shape,
  }));
}

export const PART: Part = {
  has: "players",
  unit: null,
  row: 0,
  col: 0,
  width: 1,
  title: null,
  who: [],
  shown: 12,
  across: 2,
  down: false,
  byNumber: false,
  spots: [],
  shape: null,
  form: null,
  at: null,
  bar: null,
  stats: [],
};

/** Who a group is on boards that say it in words the layout doesn't use. */
export const ROLES: Record<string, readonly string[]> = {
  football: ["QB", "RB", "FB", "WR", "TE", "OL", "DL", "LB", "DB", "CB", "S", "K", "P", "LS", "KR", "PR", "ALL"],
  basketball: ["START", "BENCH", "G", "F", "C", "ALL"],
  baseball: ["LINEUP", "BENCH", "PITCH", "HIT", "C", "IF", "OF", "ALL"],
  volleyball: ["SIX", "BENCH", "S", "OH", "MB", "OPP", "L", "DS", "ALL"],
  ice_hockey: ["LINE1", "LINE2", "LINE3", "LINE4", "PAIRS", "F", "D", "G", "EXTRA", "ALL"],
};
export const SPOTS: Record<string, readonly string[]> = {
  football: [
    "LT",
    "LG",
    "C",
    "RG",
    "RT",
    "TE",
    "QB",
    "RB",
    "FB",
    "WR",
    "X",
    "Z",
    "SLOT",
    "DE",
    "DT",
    "NT",
    "EDGE",
    "WLB",
    "MLB",
    "SLB",
    "ILB",
    "OLB",
    "CB",
    "NB",
    "FS",
    "SS",
    "S",
  ],
  ice_hockey: ["LW", "C", "RW", "LD", "RD"],
};

const rec = (value: unknown): Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value) ? (value as Record<string, unknown>) : {};
const list = (value: unknown): unknown[] => (Array.isArray(value) ? value : []);
const oneOf = <T extends string>(value: unknown, choices: readonly T[]): T | null => ((choices as readonly unknown[]).includes(value) ? (value as T) : null);
const whole = (value: unknown, least: number, most: number, otherwise: number) =>
  typeof value === "number" && Number.isFinite(value) ? Math.min(most, Math.max(least, Math.round(value))) : otherwise;

/** The read's answer as clean facts, or null when there's no board in it. */
export function cleanFacts(raw: unknown): BoardFacts | null {
  const r = rec(raw);
  const sport = oneOf(r.sport, TEMPLATE_SPORTS);
  if (!sport) return null;
  const known = (value: unknown, codes: readonly string[]) =>
    list(value)
      .map((v) => (typeof v === "string" ? v.trim().toUpperCase() : ""))
      .filter((v) => codes.includes(v));
  const parts = list(r.parts)
    .slice(0, 40)
    .flatMap((item): Part[] => {
      const p = rec(item);
      const has = oneOf(p.has, PARTS);
      if (!has) return [];
      const spots = known(p.spots, SPOTS[sport] ?? []).slice(0, 9);
      const who = [...new Set(known(p.who, ROLES[sport]))];
      if (has === "players" && !who.length && !spots.length) return [];
      return [
        {
          has,
          unit: sport === "football" ? oneOf(p.unit, ["offense", "defense"] as const) : null,
          row: whole(p.row, 0, 20, 0),
          col: whole(p.col, 0, 8, 0),
          width: typeof p.width === "number" && p.width > 0 ? Math.min(12, p.width) : 1,
          title: cleanTitle(p.title),
          who,
          shown: whole(p.shown, 1, 40, 12),
          across: whole(p.across, 1, 6, 1),
          down: p.down === true,
          byNumber: p.byNumber === true,
          spots: spots.length > 1 ? spots : [],
          shape: oneOf(p.shape, ["box", "row", "name", "line"] as const),
          form: oneOf(p.form, ["strip", "columns", "grid", "list", "line"] as const),
          at: oneOf(p.at, ["under", "beside", "before"] as const),
          bar: typeof p.bar === "boolean" ? p.bar : null,
          stats: cleanStats(p.stats),
        },
      ];
    });
  if (!parts.some((p) => p.has === "players")) return null;
  const shared = list(r.shared)
    .slice(0, 3)
    .flatMap((item): BoardFacts["shared"] => {
      const s = rec(item);
      const at = oneOf(s.at, ["left", "right", "middle", "top", "bottom"] as const);
      const has = [...new Set(list(s.has).flatMap((v) => oneOf(v, PARTS) ?? []))].filter(
        (v) => v === "storylines" || v === "matchup" || v === "roster" || FACT[v],
      );
      const width = typeof s.width === "number" && s.width > 0 ? s.width : undefined;
      return at && has.length ? [{ at, has, ...(width ? { width } : {}) }] : [];
    });
  return {
    sport,
    teams: oneOf(r.teams, ["beside", "stacked", "b over a"] as const) ?? "beside",
    shared: shared.filter((s, i) => shared.findIndex((x) => x.at === s.at) === i),
    bar: list(r.bar).flatMap((v) => oneOf(v, ["record", "league", "coach", "next", "streak", "unit"] as const) ?? []),
    parts,
    player: cleanFace(r.player),
    look: cleanLook(r.look),
    storySize: oneOf(r.storySize, STORY_SIZES) ?? "usual",
    ...(r.rails === true ? { rails: true as const } : {}),
    ...(r.only === true ? { only: true as const } : {}),
  };
}

/** The page with every column that's storylines and no players made wider by this much. */
export function widen(part: Area, by: number): Area {
  if ("block" in part) return part;
  if ("rows" in part) return { ...part, rows: part.rows.map((p) => widen(p, by)) };
  return {
    ...part,
    cols: part.cols.map((p) => {
      const blocks = blocksOf(p);
      const wider = blocks.some((b) => b.is === "stories") && !blocks.some((b) => b.is === "players" || b.is === "list" || b.is === "bench");
      return wider ? { ...p, size: p.size * by } : widen(p, by);
    }),
  };
}

/** The saved layout, or null when the facts don't make a board. */
export function compose(facts: BoardFacts): BoardLayout | null {
  const football = facts.sport === "football";
  let parts = facts.parts;
  if (football) {
    // A part that didn't say its unit is told by who's in it.
    const unitOf = (part: Part) =>
      part.unit ??
      (part.who.some((w) => ["DL", "LB", "DB", "CB", "S"].includes(w)) || part.spots.some((s) => /^(D|N[TB]|EDGE|.LB|CB|FS|SS|S$)/.test(s))
        ? "defense"
        : "offense");
    parts = parts.map((part) => ({ ...part, unit: unitOf(part) }));
    for (const unit of ["offense", "defense"] as const) {
      const other = unit === "offense" ? "defense" : "offense";
      if (!parts.some((p) => p.unit === unit && p.has === "players"))
        parts = [
          ...parts,
          ...otherUnit(
            unit,
            parts.filter((p) => p.unit === other),
          ),
        ];
    }
  }
  const [a, b] = football
    ? [
        half(
          "a",
          parts.filter((p) => p.unit === "offense"),
          facts,
        ),
        half(
          "b",
          parts.filter((p) => p.unit === "defense"),
          facts,
        ),
      ]
    : [half("a", parts, facts), half("b", parts, facts)];
  const stories = (of: Team, size = 1) => area({ is: "stories", of, title: null }, size);
  /** The two teams in the order the page has them: left to right, or top to bottom. */
  const order: [Team, Team] = facts.teams === "b over a" ? ["b", "a"] : ["a", "b"];
  const pair = () => order.map((of) => stories(of));
  const at = (where: string) => facts.shared.find((s) => s.at === where);
  // The two teams' storylines never share a box (Jed, Dec 27): where a board has one for both, it's two.
  const told = facts.shared.find((s) => s.has.includes("storylines"))?.at;
  const rest = (where: string) => (at(where)?.has ?? []).filter((kind) => kind !== "storylines");
  const column = (where: string, size: number) => {
    const s = at(where);
    if (!s) return [];
    const wide = Math.min(0.9, Math.max(0.36, s.width ?? size));
    const under = sharedColumn(rest(where), "both", false);
    if (told !== where) return under.length ? [stack(under, wide)] : [];
    return [stack([where === "middle" && facts.teams === "beside" ? line(pair()) : stack(pair(), 2), ...under], where === "middle" ? STORY_MIDDLE : wide)];
  };
  const band = (where: string) => {
    const under = sharedColumn(rest(where), "both", true).filter((part) => !("cols" in part) || part.cols.length);
    return told === where ? [line(pair()), ...under] : at(where) ? under : [];
  };
  const middle = column("middle", facts.teams === "beside" ? MIDDLE : 1);
  let page: Area = facts.teams === "beside" ? line([a, ...middle, b]) : stack(order[0] === "a" ? [a, ...middle, b] : [b, ...middle, a]);
  // A rail of storylines is one down each side, each team's on its own, and what was under them goes along: how the two compare, then the rest.
  if (facts.rails && (told === "left" || told === "right")) {
    const rail = STORY_RAIL + 0.04;
    page = line([stories(order[0], rail), { ...page, size: 2 }, stack([stories(order[1]), ...sharedColumn(rest(told), "both", false)], rail)]);
  } else if ((told === "left" || told === "right") && facts.teams !== "stacked") {
    const under = rest(told);
    const [first, last] = [under.filter((kind) => kind === "matchup"), under.filter((kind) => kind !== "matchup")];
    page = line([
      stack([stories("a"), ...sharedColumn(first, "both", false)], STORY_RAIL),
      { ...page, size: 2 },
      stack([stories("b"), ...sharedColumn(last, "both", false)], STORY_RAIL),
    ]);
    const other = told === "left" ? "right" : "left";
    const more = column(other, SIDE_COLUMN);
    if (more.length) page = line(other === "right" ? [{ ...page, size: 2.6 }, ...more] : [...more, { ...page, size: 2.6 }]);
  } else {
    const [left, right] = [column("left", SIDE_COLUMN), column("right", SIDE_COLUMN)];
    if (left.length || right.length) page = line([...left, { ...page, size: 2 }, ...right]);
  }
  const [top, bottom] = [band("top"), band("bottom")];
  if (top.length || bottom.length) page = stack([...top, page, ...bottom]);
  const layout = cleanLayout({ v: 2, sport: facts.sport, page, look: facts.look, only: facts.only });
  const by = WIDER[facts.storySize ?? "usual"];
  return layout && by !== 1 ? cleanLayout({ ...layout, page: widen(layout.page, by) }) : layout;
}

// -----------------------------------------------------------------------------
// "What it copied", in plain words
// -----------------------------------------------------------------------------

const BIO_WORDS: Record<BioPart, string> = {
  position: "position",
  year: "class",
  height: "height",
  weight: "weight",
  home: "hometown",
  from: "last school",
  hands: "bats and throws",
};
const and = (words: readonly string[]) => (words.length < 2 ? words.join("") : `${words.slice(0, -1).join(", ")} and ${words.at(-1)}`);

export function layoutSummary(layout: BoardLayout): string[] {
  const all: { block: Block }[] = [];
  const walk = (a: Area) => ("block" in a ? void all.push({ block: a.block }) : ("rows" in a ? a.rows : a.cols).forEach(walk));
  walk(layout.page);
  const blocks = all.map((x) => x.block);
  const groups = blocks.filter((b) => b.is === "players");
  const faces = groups.filter((g) => g.face.shape !== "name");
  const main = faces[0]?.face ?? groups[0]?.face;
  const stats = [...new Set(faces.flatMap((g) => g.face.stats))];
  const out: string[] = [];
  const spots = groups.some((g) => g.spots);
  const rows = faces.length > 0 && faces.every((g) => g.face.shape === "row");
  out.push(
    spots
      ? "Players in their spots, with the second string over them"
      : rows
        ? `A row for each player${groups.some((g) => g.order === "number") ? ", in number order" : ""}`
        : `Boxes, up to ${Math.max(...groups.map((g) => g.across))} across`,
  );
  const names = [...new Set(groups.map((g) => g.title).filter((t): t is string => Boolean(t)))];
  if (names.length > 1) out.push(`Groups: ${names.join(", ")}`);
  if (stats.length) out.push(`Stats, in your order: ${stats.join(", ")}`);
  if (main?.second)
    out.push(
      {
        totals: "Season totals under the averages",
        last: "The last game under the season",
        year: "Last year under this one",
        career: "Career under the season",
      }[main.second],
    );
  if (main?.bio.length) out.push(`Beside each name: ${and(main.bio.filter((b) => BIO.includes(b)).map((b) => BIO_WORDS[b]))}`);
  if (main?.notes) out.push("Notes on each player");
  if (blocks.some((b) => b.is === "field")) out.push("The field, with who's where");
  if (blocks.some((b) => b.is === "list")) out.push("A roster by number beside the board");
  const told: Partial<Record<Fact, string>> = {
    coach: "the coach",
    staff: "the staff",
    stats: "team stats",
    quarters: "scoring by quarter",
    results: "results",
    last: "the last game",
    schedule: "the schedule",
    leaders: "leaders",
    notes: "team notes",
  };
  const facts = [...new Set(blocks.flatMap((b) => (b.is === "facts" ? b.shows : [])))].flatMap((f) => told[f] ?? []);
  if (facts.length) out.push(`Boxes for ${and(facts)}`);
  if (blocks.some((b) => b.is === "team" && b.shows.includes("next"))) out.push("The next two games beside each team's name");
  out.push(blocks.some((b) => b.is === "stories") ? "Storylines for each team, where your board keeps its notes" : "Each team's storylines down its own side");
  const blanks = [...new Set(faces.flatMap((g) => g.face.blanks))];
  if (blanks.length) out.push(`${blanks.join(", ")}: real stats on screen, blank when you print`);
  if (layout.look.mark && MARKS.includes(layout.look.mark)) out.push("Your highlighting, in your colors");
  return out;
}
