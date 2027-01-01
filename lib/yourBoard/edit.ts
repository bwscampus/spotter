import type { SavedBoard } from "@/lib/live/template";
import { ROLES, compose } from "./compose";
import { templateFacts } from "./fromSaved";
import { EVERY } from "./info";
import {
  blocksOf,
  cleanFace,
  cleanLayout,
  cleanLook,
  cleanStats,
  cleanTitle,
  FACTS,
  inNameBar,
  type Area,
  type Block,
  type BoardLayout,
  type Fact,
  type Team,
} from "./layout";

// =============================================================================
// Changing a board one box at a time (Jed, Dec 29: "Edit board doesn't really
// work and it needs to"). A change says which box and what to do with it, and
// everything it doesn't name stays exactly where it was. The buttons on the
// edit page make these changes themselves; a comment is turned into them by the
// AI (lib/upload/boardEdit.ts). Boxes are counted from 1 in the page's order;
// 0 is the whole page. Pure.
//
// The two teams' halves are laid out the same, so a change to one team's box is
// made to the other team's too. Storylines aren't in a half: each team's moves
// alone.
// =============================================================================

export const WHERES = ["above", "below", "left", "right"] as const;
export type Where = (typeof WHERES)[number];
/** "upcoming", the next two games, goes in the name bars (Jed, Dec 30); the rest are boxes. */
export const ADDS = ["storylines", "matchup", ...FACTS.filter((fact) => fact !== "rest" && fact !== "other" && fact !== "next")] as const;
export type Add = (typeof ADDS)[number];
export const SETTINGS = [
  "title",
  "across",
  "shown",
  "order",
  "who",
  "shape",
  "stats",
  "form",
  "at",
  "second",
  "bio",
  "notes",
  "bar",
  "shows",
  "number",
  "name",
  "caps",
  "tinted",
  "first",
  "lines",
  "corners",
  "shade",
  "joined",
] as const;
export type Setting = (typeof SETTINGS)[number];

export type Op =
  | { do: "move"; box: number; to: number; where: Where }
  | { do: "remove"; box: number; only: Fact[] }
  | { do: "add"; what: Add; whose: "away" | "home" | "both"; to: number; where: Where }
  | { do: "size"; box: number; way: "wider" | "taller"; times: number }
  /** `alike`: also every other group of players with the same setting now. */
  | { do: "set"; box: number; setting: Setting; values: string[]; alike?: boolean }
  | { do: "teams"; how: "swap" | "beside" | "stacked" }
  /** Takes the team info out of the empty spots among the players. */
  | { do: "unfill" };

type Leaf = { size: number; block: Block; id: number };
type Split = { size: number; dir: "rows" | "cols"; parts: Tree[] };
type Tree = Leaf | Split;
const isLeaf = (tree: Tree): tree is Leaf => "block" in tree;
const leaves = (tree: Tree): Leaf[] => (isLeaf(tree) ? [tree] : tree.parts.flatMap(leaves));

function toTree(area: Area, next: { id: number }): Tree {
  if ("block" in area) return { size: area.size, block: area.block, id: ++next.id };
  return "rows" in area
    ? { size: area.size, dir: "rows", parts: area.rows.map((part) => toTree(part, next)) }
    : { size: area.size, dir: "cols", parts: area.cols.map((part) => toTree(part, next)) };
}
const toArea = (tree: Tree): Area =>
  isLeaf(tree) ? { size: tree.size, block: tree.block } : ({ size: tree.size, [tree.dir]: tree.parts.map(toArea) } as Area);

/** Without this leaf; splits left with one part become it, and a part in a split of the same direction joins it. */
function without(tree: Tree, id: number): Tree | null {
  if (isLeaf(tree)) return tree.id === id ? null : tree;
  const parts = tree.parts.flatMap((part) => without(part, id) ?? []);
  if (!parts.length) return null;
  return parts.length === 1 ? { ...parts[0], size: tree.size } : { ...tree, parts };
}

const DIR = { above: "rows", below: "rows", left: "cols", right: "cols" } as const;
const FIRST = { above: true, left: true, below: false, right: false } as const;
/** A column of its own beside the whole page, as a share of it. */
const RAIL = 0.24;

/** Puts a leaf next to a box, or along a side of the whole page (0). */
function put(tree: Tree, leaf: Leaf, to: number, where: Where): Tree {
  const dir = DIR[where];
  const next = (made: Tree[], add: Tree) => (FIRST[where] ? [add, ...made] : [...made, add]);
  if (to === 0) {
    if (dir === "rows")
      return !isLeaf(tree) && tree.dir === "rows"
        ? { ...tree, parts: next(tree.parts, { ...leaf, size: 1 }) }
        : { size: 1, dir, parts: next([{ ...tree, size: 1 }], { ...leaf, size: 1 }) };
    if (!isLeaf(tree) && tree.dir === "cols") return { ...tree, parts: next(tree.parts, { ...leaf, size: tree.parts.reduce((n, p) => n + p.size, 0) * RAIL }) };
    return { size: 1, dir, parts: next([{ ...tree, size: 1 }], { ...leaf, size: RAIL }) };
  }
  if (isLeaf(tree)) return tree.id === to ? { size: tree.size, dir, parts: next([{ ...tree, size: 1 }], { ...leaf, size: 1 }) } : tree;
  const at = tree.parts.findIndex((part) => isLeaf(part) && part.id === to);
  if (at >= 0 && tree.dir === dir) {
    const parts = [...tree.parts];
    parts.splice(FIRST[where] ? at : at + 1, 0, { ...leaf, size: dir === "cols" ? parts[at].size : 1 });
    return { ...tree, parts };
  }
  return { ...tree, parts: tree.parts.map((part) => put(part, leaf, to, where)) };
}

const swapTeam = (block: Block): Block => ("of" in block && block.of !== "both" ? ({ ...block, of: block.of === "a" ? "b" : "a" } as Block) : block);
const mapLeaves = (tree: Tree, to: (leaf: Leaf) => Leaf): Tree => (isLeaf(tree) ? to(tree) : { ...tree, parts: tree.parts.map((part) => mapLeaves(part, to)) });
const holds = (tree: Tree, team: Team) => leaves(tree).some(({ block }) => block.is === "team" && block.of === team);

/** The two halves side by side, or one over the other. */
function arrange(tree: Tree, dir: "rows" | "cols"): Tree {
  if (isLeaf(tree)) return tree;
  const [a, b] = (["a", "b"] as const).map((team) => tree.parts.findIndex((part) => holds(part, team)));
  if (a < 0 || b < 0) return tree;
  if (a === b) return { ...tree, parts: tree.parts.map((part, i) => (i === a ? arrange(part, dir) : part)) };
  return { ...tree, dir, parts: tree.parts.map((part, i) => (i === a || i === b ? { ...part, size: 1 } : part)) };
}

/** Football's halves are the offense and the defense, each with its own groups: they trade places, and nobody changes unit. */
function trade(tree: Tree): Tree | null {
  if (isLeaf(tree)) return null;
  const [a, b] = (["a", "b"] as const).map((team) => tree.parts.findIndex((part) => holds(part, team)));
  if (a < 0 || b < 0) return null;
  if (a !== b) return { ...tree, parts: tree.parts.map((part, i) => (i === a ? tree.parts[b] : i === b ? tree.parts[a] : part)) };
  const inside = trade(tree.parts[a]);
  return inside && { ...tree, parts: tree.parts.map((part, i) => (i === a ? inside : part)) };
}

/** The other team's copy of a box in the first one's half. Football's two halves are different pages, and storylines aren't in one. */
const twinOf = (tree: Tree, leaf: Leaf, sport: string): Leaf | null => (leaf.block.is === "stories" ? null : matchOf(tree, leaf, sport));
/** The same place on the other team's side, storylines too. */
function matchOf(tree: Tree, leaf: Leaf, sport: string): Leaf | null {
  const { block } = leaf;
  if (sport === "football" || !("of" in block) || block.of === "both") return null;
  const of = (team: Team) => leaves(tree).filter((l) => l.block.is === block.is && "of" in l.block && l.block.of === team);
  const [mine, theirs] = block.of === "a" ? [of("a"), of("b")] : [of("b"), of("a")];
  return mine.length === theirs.length ? theirs[mine.indexOf(leaf)] : null;
}

/** "Everything else the team has" said by name, so one of them can be taken off and stay off. */
function settle(tree: Tree): Tree {
  const all = leaves(tree).flatMap(({ block }) => (block.is === "facts" ? block.shows : []));
  const inBar = leaves(tree).some(({ block }) => block.is === "team" && block.shows.includes("coach"));
  const left = EVERY.filter((fact) => !["staff", "results", "leaders", ...(inBar ? ["coach"] : [])].includes(fact) && !all.includes(fact));
  return mapLeaves(tree, (leaf) => {
    const { block } = leaf;
    if (block.is !== "facts" || !block.shows.includes("rest")) return leaf;
    const shows = [...block.shows.filter((fact) => fact !== "rest"), ...left];
    return { ...leaf, block: { ...block, shows: shows.length ? shows : ["notes"] } };
  });
}

const SHAPE_LINE = { shape: "row", form: "line", at: "beside", bar: false, slim: true } as const;
/** What one player's box looks like: said about one, it's for everyone whose box is the same in that way. */
export const FACE: readonly Setting[] = ["shape", "stats", "form", "at", "second", "bio", "notes", "bar"];
const LOOKS: readonly Setting[] = ["number", "name", "caps", "tinted", "first", "lines", "corners", "shade", "joined"];
const yes = (value: string | undefined) => /^(yes|true|on)$/i.test(value ?? "");
const whole = (value: string | undefined) => (value && /^\d{1,2}$/.test(value) ? Number(value) : null);

function setOn(block: Block, setting: Setting, values: readonly string[], sport: string): Block | null {
  const [value] = values;
  if (setting === "title") return "title" in block ? { ...block, title: cleanTitle(value) } : null;
  if (setting === "shows") {
    if (block.is === "team") return { ...block, shows: [...new Set(values.map((v) => (inNameBar(v) ? "next" : v)))] as typeof block.shows };
    return block.is === "facts" ? { ...block, shows: values as Fact[] } : null;
  }
  if (block.is !== "players") return null;
  const face = (more: object): Block => ({ ...block, face: cleanFace({ ...block.face, ...more }) });
  const n = whole(value);
  switch (setting) {
    case "across":
      return n && !block.spots ? { ...block, across: n } : null;
    case "shown":
      return n ? { ...block, top: n } : null;
    case "order":
      return { ...block, order: value === "number" ? "number" : "start" };
    case "who": {
      const who = values.map((v) => v.toUpperCase()).filter((v) => ROLES[sport]?.includes(v));
      return who.length ? { ...block, who } : null;
    }
    case "shape":
      if (value === "line") return face(SHAPE_LINE);
      return face(block.face.slim ? { shape: value, slim: false, form: "strip", at: value === "row" ? "beside" : "under" } : { shape: value });
    case "stats":
      return face({ stats: cleanStats(values) });
    case "notes":
      return n === null ? null : face({ notes: n });
    case "bar":
      return face({ bar: yes(value) });
    case "bio":
      return face({ bio: values });
    case "second":
      return face({ second: value === "none" ? null : value });
    case "form":
    case "at":
      return face({ [setting]: value });
    default:
      return null;
  }
}

export type Edited = {
  layout: BoardLayout;
  /** Where each box is now, by where it was: null when it's gone. */
  moved: (box: number) => number | null;
  /** The changes that couldn't be made, by their place in the list. */
  refused: number[];
};

/** The board with these changes made, in order. Each names boxes by the numbers they had at the start. */
export function edit(layout: BoardLayout, ops: readonly Op[]): Edited {
  const ids = { id: 0 };
  let tree = toTree(layout.page, ids);
  let filled = !layout.only || layout.spares === true;
  let { look } = layout;
  const { sport } = layout;
  const refused: number[] = [];
  const count = ids.id;
  const find = (id: number) => leaves(tree).find((leaf) => leaf.id === id);

  /** Puts the next two games in these teams' name bars, or takes them off. "Everything else" would bring them back, so it's said by name. */
  const nextIn = (of: Team | "both", on: boolean) => {
    if (!on) tree = settle(tree);
    tree = mapLeaves(tree, (l) => {
      if (l.block.is !== "team" || (of !== "both" && l.block.of !== of) || l.block.shows.includes("next") === on) return l;
      return { ...l, block: { ...l.block, shows: on ? [...l.block.shows, "next"] : l.block.shows.filter((show) => show !== "next") } };
    });
  };

  const run = (op: Op): boolean => {
    switch (op.do) {
      case "teams":
        if (op.how === "swap" && sport === "football") {
          const traded = trade(tree);
          tree = traded ?? tree;
          return traded !== null;
        }
        tree = op.how === "swap" ? mapLeaves(tree, (leaf) => ({ ...leaf, block: swapTeam(leaf.block) })) : arrange(tree, op.how === "beside" ? "cols" : "rows");
        return true;
      case "unfill":
        if (!filled) return false;
        filled = false;
        return true;
      case "add": {
        const target = op.to === 0 ? null : find(op.to);
        if (op.to !== 0 && !target) return false;
        const of = op.whose === "both" ? "both" : op.whose === "away" ? "a" : "b";
        if (op.what === "upcoming") {
          nextIn(sport === "football" ? of : "both", true);
          return true;
        }
        const make = (whose: Team | "both"): Block =>
          op.what === "matchup"
            ? { is: "matchup", title: null }
            : op.what === "storylines"
              ? { is: "stories", of: whose, title: null }
              : {
                  is: "facts",
                  of: whose,
                  shows: [op.what],
                  as: whose !== "both" && ["coach", "last"].includes(op.what) ? "line" : "cards",
                };
        if (op.what === "matchup" && leaves(tree).some((l) => l.block.is === "matchup")) return false;
        // The two teams' storylines never share a box (Jed, Dec 27).
        if (op.what === "storylines" && of === "both") {
          for (const team of ["b", "a"] as const) tree = put(tree, { size: 1, block: make(team), id: ++ids.id }, op.to, op.where);
          return true;
        }
        // The same fact isn't said twice (Jed, Dec 29): it moves out of the box that had it.
        if (op.what !== "matchup" && op.what !== "storylines")
          for (const leaf of leaves(tree))
            // "Everything else" leaves out what another box names, all by itself.
            if (leaf.block.is === "facts" && leaf.block.shows.includes(op.what)) take(leaf, [op.what]);
        const twin = target && of !== "both" ? twinOf(tree, target, sport) : null;
        if (op.to !== 0 && !find(op.to)) return false;
        tree = put(tree, { size: 1, block: make(of), id: ++ids.id }, op.to, op.where);
        // Next to one team's box, in its half: the other half gets its own.
        if (twin && find(twin.id) && op.what !== "storylines")
          tree = put(tree, { size: 1, block: make(of === "a" ? "b" : "a"), id: ++ids.id }, twin.id, op.where);
        return true;
      }
      case "move": {
        const leaf = find(op.box);
        const target = op.to === 0 ? null : find(op.to);
        if (!leaf || op.box === op.to || (op.to !== 0 && !target)) return false;
        const twin = twinOf(tree, leaf, sport);
        const other = target ? matchOf(tree, target, sport) : null;
        // One team's box over the other's own is the two halves changing places: that's "teams".
        if (twin && target && twin.id === target.id) return false;
        const same = target && "of" in target.block && "of" in leaf.block && target.block.of === leaf.block.of;
        // Next to one team's own box, the other team's copy goes next to theirs, or neither moves.
        if (twin && same && !other) return false;
        const go = (from: Leaf, to: number) => {
          const rest = without(tree, from.id);
          if (rest) tree = put(rest, find(from.id)!, to, op.where);
        };
        go(leaf, op.to);
        if (twin) go(twin, other && same ? other.id : op.to);
        return true;
      }
      case "remove": {
        const leaf = find(op.box);
        if (!leaf) return false;
        // Asked to take the next games off, whichever box they pointed at: they're in the name bar.
        if (op.only.some(inNameBar)) {
          const of = "of" in leaf.block && sport === "football" ? leaf.block.of : "both";
          const had = leaves(tree).some(({ block }) => block.is === "team" && (of === "both" || block.of === of) && block.shows.includes("next"));
          if (had) nextIn(of, false);
          const only = op.only.filter((fact) => !inNameBar(fact));
          return only.length ? run({ ...op, only }) : had;
        }
        // Nobody on the roster goes missing, and every board says whose it is.
        const kept = (l: Leaf) =>
          l.block.is === "team" ||
          l.block.is === "bench" ||
          (l.block.is === "players" && leaves(tree).filter((x) => x.block.is === "players" && "of" in l.block && x.block.of === l.block.of).length < 2);
        if (kept(leaf)) return false;
        const twin = twinOf(tree, leaf, sport);
        let did = false;
        for (const l of twin ? [leaf, twin] : [leaf]) {
          const before = tree;
          if (op.only.length && l.block.is === "facts") take(l, op.only);
          else tree = without(tree, l.id) ?? tree;
          did ||= tree !== before;
        }
        if (did) filled = false;
        return did;
      }
      case "size": {
        const leaf = find(op.box);
        if (!leaf || !(op.times > 0)) return false;
        const twin = twinOf(tree, leaf, sport);
        const dir = op.way === "wider" ? "cols" : "rows";
        // Teams over each other share a column: it's made wider once.
        const shared = twin !== null && partOf(tree, leaf.id, dir) === partOf(tree, twin.id, dir);
        for (const l of twin && !shared ? [leaf, twin] : [leaf]) {
          const sized = grown(tree, l.id, dir, Math.min(3, Math.max(0.34, op.times)));
          if (!sized) return false;
          tree = sized;
        }
        return true;
      }
      case "set": {
        if (LOOKS.includes(op.setting)) {
          const value = ["caps", "tinted", "shade", "joined"].includes(op.setting) ? yes(op.values[0]) : op.values[0];
          const next = cleanLook({ ...look, [op.setting]: value });
          if (next[op.setting as "number"] !== value) return false;
          look = next;
          return true;
        }
        const leaf = op.box === 0 ? null : find(op.box);
        if (op.box !== 0 && !leaf) return false;
        const twin = leaf ? twinOf(tree, leaf, sport) : null;
        if (op.setting === "shows" && leaf?.block.is === "team" && leaf.block.shows.includes("next") && !op.values.some(inNameBar))
          nextIn(twin ? "both" : leaf.block.of, false);
        if (op.setting === "shows" && leaf?.block.is === "facts" && op.values.some(inNameBar)) {
          nextIn(twin ? "both" : leaf.block.of, true);
          const values = op.values.filter((value) => !inNameBar(value));
          if (values.length) return run({ ...op, values });
          for (const l of twin ? [leaf, twin] : [leaf]) tree = without(tree, l.id) ?? tree;
          return true;
        }
        const now = (l: Leaf) => (l.block.is === "players" ? JSON.stringify(l.block.face[op.setting as "stats"]) : null);
        const on = leaf
          ? [leaf.id, twin?.id, ...(op.alike && now(leaf) ? leaves(tree).flatMap((l) => (now(l) === now(leaf) ? [l.id] : [])) : [])]
          : leaves(tree).flatMap((l) => (l.block.is === "players" ? [l.id] : []));
        let did = false;
        tree = mapLeaves(tree, (l) => {
          const block = on.includes(l.id) ? setOn(l.block, op.setting, op.values, sport) : null;
          if (block) did = true;
          return block ? { ...l, block } : l;
        });
        return did;
      }
    }
  };
  /** Takes these kinds out of a box of team info, and the box with them when that's all it had. */
  const take = (asked: Leaf, kinds: readonly Fact[]) => {
    if (asked.block.is !== "facts") return;
    // "Everything else" is only said by name once one of them has to stay off: until then it's drawn as it was.
    if (asked.block.shows.includes("rest")) tree = settle(tree);
    const leaf = find(asked.id);
    if (leaf?.block.is !== "facts") return;
    const shows = leaf.block.shows.filter((fact) => !kinds.includes(fact));
    if (shows.length === leaf.block.shows.length) return;
    tree = shows.length
      ? mapLeaves(tree, (l) => (l.id === leaf.id && l.block.is === "facts" ? { ...l, block: { ...l.block, shows } } : l))
      : (without(tree, leaf.id) ?? tree);
  };

  /** Nothing is lost to a step: a page that couldn't be saved whole isn't made. */
  const kept = () => {
    const made = cleanLayout({ ...layout, page: toArea(tree), look, only: true });
    return made !== null && blocksOf(made.page).length === leaves(tree).length;
  };
  ops.forEach((op, i) => {
    const before = { tree, look, filled };
    if (run(op) && kept()) return;
    ({ tree, look, filled } = before);
    refused.push(i);
  });
  // The boxes that fill empty spots among the players stay as they were, until someone takes a box off.
  const made = cleanLayout({ ...layout, page: toArea(tree), look, only: true, spares: filled });
  if (!made) return { layout, moved: (box) => box, refused: ops.map((_, i) => i) };
  const now = leaves(tree).map((leaf) => leaf.id);
  return { layout: made, moved: (box) => (box >= 1 && box <= count && now.includes(box) ? now.indexOf(box) + 1 : null), refused };
}

/** The part `grown` would size for this box. */
function partOf(tree: Tree, id: number, dir: "rows" | "cols"): Tree | null {
  if (isLeaf(tree)) return null;
  const part = tree.parts.find((p) => leaves(p).some((leaf) => leaf.id === id));
  return part ? (partOf(part, id, dir) ?? (tree.dir === dir ? part : null)) : null;
}

/** The nearest part side by side with others (or one over another) that holds the box, this many times as big; null when it has the whole width (or height). */
function grown(tree: Tree, id: number, dir: "rows" | "cols", by: number): Tree | null {
  if (isLeaf(tree)) return null;
  const at = tree.parts.findIndex((part) => leaves(part).some((leaf) => leaf.id === id));
  if (at < 0) return null;
  const inside = grown(tree.parts[at], id, dir, by) ?? (tree.dir === dir ? { ...tree.parts[at], size: tree.parts[at].size * by } : null);
  return inside && { ...tree, parts: tree.parts.map((part, i) => (i === at ? inside : part)) };
}

/** The four ways a box can go one step, as changes; a way that leads nowhere is left out. */
export function steps(layout: BoardLayout, box: number): Partial<Record<"up" | "down" | "left" | "right", Op>> {
  const tree = toTree(layout.page, { id: 0 });
  const leaf = leaves(tree).find((l) => l.id === box);
  if (!leaf || leaf.block.is === "team" || leaf.block.is === "bench") return {};
  const path: { split: Split; at: number }[] = [];
  const walk = (node: Tree): boolean => {
    if (isLeaf(node)) return node.id === box;
    return node.parts.some((part, at) => {
      path.push({ split: node, at });
      if (walk(part)) return true;
      path.pop();
      return false;
    });
  };
  walk(tree);
  const out: Partial<Record<"up" | "down" | "left" | "right", Op>> = {};
  const team = "of" in leaf.block && leaf.block.of !== "both" ? leaf.block.of : null;
  const other = (part: Tree) =>
    leaves(part).every((l) => "of" in l.block && team && l.block.of !== team && l.block.of !== "both" && leaf.block.is !== "stories");
  for (const [way, dir, by] of [
    ["up", "rows", -1],
    ["down", "rows", 1],
    ["left", "cols", -1],
    ["right", "cols", 1],
  ] as const) {
    for (const { split, at } of [...path].reverse()) {
      if (split.dir !== dir) continue;
      const next = split.parts[at + by];
      if (!next) continue;
      // Not over a team's own name bar, and one team's box never lands in the other's half.
      const inside = leaves(next);
      if (other(next) || (isLeaf(next) && next.block.is === "team")) break;
      const to = by < 0 ? (dir === "rows" ? inside[0] : inside.at(-1)!) : dir === "rows" ? inside.at(-1)! : inside.at(-1)!;
      const op: Op = dir === "rows" ? { do: "move", box, to: to.id, where: by < 0 ? "above" : "below" } : { do: "move", box, to: to.id, where: "below" };
      const made = edit(layout, [op]);
      if (!made.refused.length && JSON.stringify(made.layout.page) !== JSON.stringify(edit(layout, []).layout.page)) out[way] = op;
      break;
    }
  }
  return out;
}

/** The boxes a board doesn't have yet. */
export function addable(layout: BoardLayout): Add[] {
  const all = blocksOf(layout.page);
  const shown = all.flatMap((block) => (block.is === "facts" ? block.shows : []));
  return ADDS.filter((what) => {
    if (what === "matchup") return !all.some((block) => block.is === "matchup");
    if (what === "storylines") return !all.some((block) => block.is === "stories");
    if (what === "upcoming") return all.some((block) => block.is === "team" && !block.shows.includes("next"));
    // "Everything else" already says what the team has.
    return !shown.includes(what) && !(shown.includes("rest") && !["staff", "results", "leaders"].includes(what));
  });
}

/** Puts a box where it's easy to find and move: under the last column's own boxes, or down the right side. */
export function adding(layout: BoardLayout, what: Add): Op[] {
  // Boxes in neither team's half: a column or band of their own.
  const outside = (tree: Tree): Leaf[] => (!holds(tree, "a") && !holds(tree, "b") ? leaves(tree) : isLeaf(tree) ? [] : tree.parts.flatMap(outside));
  const last = outside(toTree(layout.page, { id: 0 })).at(-1);
  return [{ do: "add", what, whose: "both", to: last?.id ?? 0, where: last ? "below" : "right" }];
}

/** Whether a box can come off the board. */
export const canRemove = (layout: BoardLayout, box: number, only: Fact[] = []): boolean => edit(layout, [{ do: "remove", box, only }]).refused.length === 0;

/** A saved board of either kind in the layout the changes are made to. */
export function editable(template: SavedBoard["template"]): BoardLayout | null {
  if ("v" in template) return template;
  const facts = templateFacts(template);
  return facts && compose(facts);
}

/** The board as numbered boxes in words, for the AI: what each is and where. */
export function outline(layout: BoardLayout): string {
  let n = 0;
  const football = layout.sport === "football";
  const whose = (of: Team | "both") =>
    of === "both" ? "both teams" : football ? (of === "a" ? "offense" : "defense") : of === "a" ? "away team" : "home team";
  const say = (block: Block): string => {
    const title = "title" in block && block.title ? `, titled "${block.title}"` : "";
    switch (block.is) {
      case "team":
        return `${whose(block.of)}'s name bar, shows ${["name", ...block.shows].join(", ")}`;
      case "stories":
        return `storylines, ${whose(block.of)}${title}`;
      case "matchup":
        return `matchup (the two teams' numbers compared)${title}`;
      case "facts":
        return `team info, ${whose(block.of)}: ${block.shows.map((fact) => (fact === "rest" ? "everything else in the team's files" : fact)).join(", ")}`;
      case "players": {
        const { face } = block;
        return `players, ${whose(block.of)}${title}: who ${block.who.join(" ")}; shown ${block.top}; across ${block.across}; order ${block.order}; shape ${
          face.shape === "row" && face.slim ? "line" : face.shape
        }; stats ${face.stats.join(", ") || "the usual ones"}; form ${face.form}; at ${face.at}; second ${face.second ?? "none"}; bio ${face.bio.join(", ") || "none"}; notes ${face.notes}`;
      }
      case "field":
        return `field drawing, ${whose(block.of)}`;
      case "list":
        return `roster by number, ${whose(block.of)}${title}`;
      case "bench":
        return `everyone else, ${whose(block.of)}${title}`;
    }
  };
  const draw = (area: Area, depth: number): string[] => {
    const pad = "  ".repeat(depth);
    if ("block" in area) return [`${pad}- BOX ${++n} (size ${area.size}): ${say(area.block)}`];
    const [name, parts] = "rows" in area ? ["TOP TO BOTTOM", area.rows] : ["LEFT TO RIGHT", area.cols];
    return [`${pad}- ${name} (size ${area.size}):`, ...parts.flatMap((part) => draw(part, depth + 1))];
  };
  const { look } = layout;
  return [
    `Sport: ${layout.sport}`,
    ...draw(edit(layout, []).layout.page, 0),
    `Look: number ${look.number}; name ${look.name}; caps ${look.caps ? "yes" : "no"}; tinted ${look.tinted ? "yes" : "no"}; first ${look.first}; lines ${look.lines}; corners ${look.corners}; shade ${look.shade ? "yes" : "no"}; joined ${look.joined ? "yes" : "no"}`,
  ].join("\n");
}

/** What the AI answered, as changes; anything that isn't one is left out. */
export function cleanOps(raw: unknown): Op[] {
  const one = <T extends string>(value: unknown, of: readonly T[]) => ((of as readonly unknown[]).includes(value) ? (value as T) : null);
  return (Array.isArray(raw) ? raw : []).slice(0, 60).flatMap((item): Op[] => {
    const r = (typeof item === "object" && item !== null ? item : {}) as Record<string, unknown>;
    const box = Number.isInteger(r.box) ? (r.box as number) : -1;
    const to = Number.isInteger(r.to) ? (r.to as number) : -1;
    const where = one(r.where, WHERES);
    const values = (Array.isArray(r.values) ? r.values : []).filter((v): v is string => typeof v === "string").slice(0, 16);
    switch (r.do) {
      case "move":
        return where ? [{ do: "move", box, to, where }] : [];
      case "remove": {
        const only = values.flatMap((v) => one(v, FACTS) ?? []);
        // Part of a box we don't know by name isn't the whole box.
        return values.length && !only.length ? [] : [{ do: "remove", box, only }];
      }
      case "add": {
        const what = r.what === "next" ? "upcoming" : one(r.what, ADDS);
        return what && where ? [{ do: "add", what, whose: one(r.whose, ["away", "home", "both"] as const) ?? "both", to, where }] : [];
      }
      case "size":
        return typeof r.times === "number" && Number.isFinite(r.times)
          ? [{ do: "size", box, way: r.how === "taller" ? "taller" : "wider", times: r.times }]
          : [];
      case "set": {
        const setting = one(r.setting, SETTINGS);
        return setting ? [{ do: "set", box, setting, values }] : [];
      }
      case "teams": {
        const how = one(r.how, ["swap", "beside", "stacked"] as const);
        return how ? [{ do: "teams", how }] : [];
      }
      default:
        return [];
    }
  });
}
