import type { BoardTemplate, SavedBoard } from "@/lib/live/template";
import { cleanFacts, compose, PART, PARTS, STORY_SIZES, widen, WIDER, type BoardFacts, type Part, type PartKind } from "./compose";
import { blocksOf, cleanLayout, type Area, type Block, type BoardLayout, type Face, type Team } from "./layout";

// =============================================================================
// What a saved board looks like, worked out from the board itself (Jed, Dec
// 29: "i just want the screen where you can leave comments on the current
// board"). Boards saved before their facts were kept (0063) are edited from
// these, so nobody is asked for the photo again. A layout goes back through the
// steps compose.ts took; an older board (lib/live/template.ts) says less, and
// what it doesn't say takes the usual.
// =============================================================================

type Split = { dir: "rows" | "cols"; parts: Area[] };
const split = (area: Area): Split | null => ("block" in area ? null : "rows" in area ? { dir: "rows", parts: area.rows } : { dir: "cols", parts: area.cols });
const has = (area: Area, team: Team) => blocksOf(area).some((b) => b.is === "team" && b.of === team);

/** A block as the kinds of part it was made from. "rest" is ours, put back by every layout. */
function kinds(block: Block): PartKind[] {
  switch (block.is) {
    case "stories":
      return ["storylines"];
    case "matchup":
      return ["matchup"];
    case "list":
      return ["roster"];
    case "facts":
      return block.shows.filter((fact): fact is Exclude<typeof fact, "rest"> => (PARTS as readonly string[]).includes(fact));
    default:
      return [];
  }
}
const kindsOf = (areas: readonly Area[]) => [...new Set(areas.flatMap(blocksOf).flatMap(kinds))];

const isLine = (face: Face) => face.shape === "row" && face.form === "line" && face.slim;

/** One team's half as its parts, by row and place. */
function halfParts(area: Area, unit: Part["unit"]): Part[] {
  const out: Part[] = [];
  const put = (block: Block, row: number, col: number, width: number) => {
    const at = { ...PART, unit, row, col, width };
    if (block.is === "players") {
      const { face } = block;
      out.push({
        ...at,
        has: "players",
        title: block.title,
        who: block.who,
        shown: block.top,
        across: block.across,
        down: block.flow === "down",
        byNumber: block.order === "number",
        spots: block.spots ?? [],
        shape: isLine(face) ? "line" : face.shape,
        form: isLine(face) ? null : face.form,
        at: isLine(face) ? null : face.at,
        bar: isLine(face) ? null : face.bar,
        stats: face.stats,
      });
    } else if (block.is === "bench") out.push({ ...at, has: "backups", title: block.title });
    else if (block.is === "field") out.push({ ...at, has: "field" });
    else for (const kind of kinds(block)) out.push({ ...at, has: kind, title: "title" in block ? block.title : null });
  };
  // A roster by number runs down one side of everything else.
  let main = area;
  let side: "first" | "last" | null = null;
  const across = split(area);
  if (across?.dir === "cols") {
    const list = across.parts.findIndex((p) => "block" in p && p.block.is === "list");
    const rest = across.parts.filter((_, i) => i !== list);
    if (list >= 0 && rest.length === 1) {
      side = list === 0 ? "first" : "last";
      main = rest[0];
      const roster = across.parts[list];
      if ("block" in roster) put(roster.block, 0, side === "first" ? 0 : 8, 1);
    }
  }
  const down = split(main);
  const lines = down?.dir === "rows" ? down.parts : [main];
  let row = 0;
  for (const line of lines) {
    if ("block" in line && line.block.is === "team") continue;
    const cols = split(line);
    if (cols?.dir === "cols") cols.parts.forEach((col, c) => blocksOf(col).forEach((block) => put(block, row, c, col.size)));
    else blocksOf(line).forEach((block) => put(block, row, 0, 1));
    row++;
  }
  return out;
}

/** A saved layout's facts, or null when it isn't laid out the way compose.ts does it. Storylines an announcer had made wider say so: the size that draws this same board wins. */
export function layoutFacts(layout: BoardLayout): BoardFacts | null {
  const same = JSON.stringify(cleanLayout(layout));
  const sized = STORY_SIZES.flatMap((storySize) => {
    const facts = readPage(storySize === "usual" ? layout : { ...layout, page: widen(layout.page, 1 / WIDER[storySize]) });
    return facts ? [{ ...facts, storySize }] : [];
  });
  return sized.find((facts) => JSON.stringify(compose(facts)) === same) ?? sized[0] ?? null;
}

function readPage(layout: BoardLayout): BoardFacts | null {
  const football = layout.sport === "football";
  const shared: BoardFacts["shared"] = [];
  const share = (at: BoardFacts["shared"][number]["at"], areas: readonly Area[], width?: number) => {
    const found = kindsOf(areas);
    if (found.length && !shared.some((s) => s.at === at)) shared.push({ at, has: found, ...(width ? { width } : {}) });
  };
  let page = layout.page;
  let halves: { a: Area; b: Area } | null = null;
  let teams: BoardFacts["teams"] = "beside";
  // From the outside of the page in, until the two teams are apart.
  for (let depth = 0; depth < 8 && !halves; depth++) {
    const cut = split(page);
    if (!cut) return null;
    const [a, b] = (["a", "b"] as const).map((team) => cut.parts.findIndex((part) => has(part, team)));
    if (a < 0 || b < 0) return null;
    const [first, last] = [Math.min(a, b), Math.max(a, b)];
    const [before, after] = [cut.parts.slice(0, first), cut.parts.slice(last + 1)];
    if (cut.dir === "cols") {
      const told = (areas: readonly Area[], team: Team) => areas.some((x) => blocksOf(x).some((block) => block.is === "stories" && block.of === team));
      if (told(before, "a") && told(after, "b")) {
        // Each team's storylines down its own side. With nothing chosen under them, they're the ones every board gets.
        const found = kindsOf([...before, ...after]);
        const usual =
          found.every((kind) => kind === "storylines" || kind === "matchup") && blocksOf(after[0]).some((x) => x.is === "facts" && x.shows.includes("rest"));
        if (!usual)
          shared.push({ at: shared.some((s) => s.at === "left") ? "right" : "left", has: ["storylines", ...found.filter((k) => k !== "storylines")] });
      } else {
        share("left", before, before[0]?.size);
        share("right", after, after[0]?.size);
      }
    } else {
      share("top", before);
      share("bottom", after);
    }
    if (a === b) {
      page = cut.parts[a];
      continue;
    }
    const between = cut.parts.slice(first + 1, last);
    teams = cut.dir === "cols" ? "beside" : a < b ? "stacked" : "b over a";
    share("middle", between, between[0]?.size);
    halves = { a: cut.parts[a], b: cut.parts[b] };
  }
  if (!halves) return null;
  const blocks = blocksOf(layout.page);
  const bar = blocks.find((block) => block.is === "team");
  const faces = blocks.flatMap((block) => (block.is === "players" ? [block.face] : []));
  const main = faces.find((face) => face.shape !== "name" && !isLine(face)) ?? faces[0];
  return cleanFacts({
    sport: layout.sport,
    teams,
    shared,
    bar: bar?.is === "team" ? bar.shows : [],
    parts: football ? [...halfParts(halves.a, "offense"), ...halfParts(halves.b, "defense")] : halfParts(halves.a, null),
    // Each part says its own stats, so one without any isn't given another's.
    player: { ...main, stats: [], slim: main ? main.slim && !isLine(main) : false },
    look: layout.look,
  });
}

const EVERYONE: Record<string, [string | null, Part["unit"], string[]][]> = {
  football: [
    ["Offense", "offense", ["QB", "RB", "FB", "WR", "TE", "OL", "K", "P", "LS"]],
    ["Defense", "defense", ["DL", "LB", "DB"]],
  ],
};

/** What an older board says about itself, in the words the new ones use. */
export function templateFacts(t: BoardTemplate): BoardFacts | null {
  const { sheet } = t;
  const rows = sheet?.rows === true;
  const cells = new Set(sheet?.cells.map((cell) => cell.kind) ?? ["position", "grade"]);
  const blanks = sheet?.blanks ?? [];
  return cleanFacts({
    sport: t.sport,
    teams: "beside",
    shared: sheet?.stories === "bottom" ? [{ at: "bottom", has: ["storylines"] }] : [],
    bar: ["record", "coach"],
    parts: (EVERYONE[t.sport] ?? [[null, null, ["ALL"]]]).map(([title, unit, who]) => ({
      ...PART,
      unit,
      title,
      who,
      shown: 40,
      across: rows ? 1 : t.columns,
      byNumber: t.order === "number",
      stats: [...t.stats, ...blanks],
    })),
    player: {
      shape: rows ? "row" : "box",
      form: rows ? "columns" : "strip",
      at: rows ? "beside" : "under",
      bio: (
        [
          ["position", "position"],
          ["grade", "year"],
          ["height", "height"],
          ["weight", "weight"],
        ] as const
      ).flatMap(([cell, bio]) => (cells.has(cell) ? [bio] : [])),
      notes: rows ? (cells.has("notes") ? 2 : 0) : { none: 0, small: 2, large: 4 }[t.notes],
      blanks,
    },
    look: {
      number: rows ? "cell" : sheet?.fill ? "block" : "box",
      name: t.type === "condensed" ? "condensed" : t.type === "bold" ? "wide" : "plain",
      caps: !rows,
      lines: t.lines,
      corners: t.corners,
      joined: rows,
    },
  });
}

/** What a redo of a saved board starts from, when it was saved without its facts. */
export const savedFacts = (template: SavedBoard["template"]): BoardFacts | null => ("v" in template ? layoutFacts(template) : templateFacts(template));
