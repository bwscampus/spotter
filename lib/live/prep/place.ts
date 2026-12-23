import type { Info } from "./info";
import type { Placed, Section } from "./sections";

// =============================================================================
// Where everything goes on a team's panel (Jed, Dec 22). The panel is one CSS
// grid, and every band, player and info tile is a direct child of it, so a
// player keeps their own element (and stays open) when they're dragged, when
// the view changes, or when a neighbour opens.
//
// - layOut: which row and slot each thing rests in. React draws from it.
// - place: the grid lines for that, given who's open. React uses it with
//   nobody open; the board's writer runs it again on every open and close
//   (components/live/prep/arrange.ts) and writes the result to the DOM, so it
//   is on the voice path (TECH_RULES rule 1): plain arithmetic.
// =============================================================================

export type View = "boxes" | "rows";
export type Item = { kind: "band" | "tile" | "info"; row: number; at: number; span: number; hidden: boolean };
export type Child =
  | ({ kind: "band"; section: Section } & Omit<Item, "kind">)
  | ({ kind: "tile"; section: Section; placed: Placed; index: number } & Omit<Item, "kind">)
  | ({ kind: "info"; info: Info } & Omit<Item, "kind">);
export type Panel = { view: View; cols: number; children: Child[]; rows: number; bands: number };

/** The grid's columns: 3 and 4 across both divide it. */
export const TRACKS = 12;

/**
 * Boxes: a section starts on its own row, unless all of it fits in the space
 * the last one left (a quarterback beside the running backs). What's still
 * empty at the end of a row takes a team info tile. `empty`: sections with
 * nobody in them show their band (while someone is being dragged).
 */
function boxes(sections: readonly Section[], cols: number, info: readonly Info[], empty: boolean): Child[] {
  type Row = { bands: { section: Section; at: number; span: number }[]; tiles: { section: Section; placed: Placed; index: number }[]; hidden: boolean };
  const rows: Row[] = [];
  for (const section of sections) {
    const tiles = section.players.map((placed, index) => ({ section, placed, index }));
    if (!tiles.length && (!empty || section.hidden)) continue;
    const last = rows.at(-1);
    if (last && !section.hidden && tiles.length && last.tiles.length && tiles.length <= cols - last.tiles.length) {
      const before = last.tiles.at(-1)!.section;
      if (!last.bands.length) last.bands.push({ section: before, at: 0, span: last.tiles.length });
      last.bands.push({ section, at: last.tiles.length, span: tiles.length });
      last.tiles.push(...tiles);
      continue;
    }
    for (let i = 0; i < Math.max(1, tiles.length); i += cols)
      rows.push({ bands: i ? [] : [{ section, at: 0, span: cols }], tiles: tiles.slice(i, i + cols), hidden: section.hidden });
  }
  // One tile per gap first; the widest gaps split while there are tiles left.
  const gaps = rows.flatMap((row, r) => (!row.hidden && row.tiles.length && row.tiles.length < cols ? [{ r, parts: [cols - row.tiles.length] }] : []));
  for (let spare = info.length - gaps.length; spare > 0; spare--) {
    const widest = gaps.filter((g) => g.parts[0] > 1).sort((a, b) => b.parts[0] - a.parts[0])[0];
    if (!widest) break;
    widest.parts = [widest.parts[0] - 1, ...widest.parts.slice(1), 1];
  }
  let next = 0;
  const out: Child[] = [];
  rows.forEach((row, r) => {
    // The row's last band runs to its end, over the info beside it.
    const end = row.bands.at(-1);
    if (end) end.span = cols - end.at;
    const hidden = row.hidden;
    for (const band of row.bands) out.push({ kind: "band", row: r, hidden, ...band });
    row.tiles.forEach((tile, at) => out.push({ kind: "tile", row: r, at, span: 1, hidden, ...tile }));
    let at = row.tiles.length;
    for (const span of gaps.find((g) => g.r === r)?.parts ?? []) {
      if (info[next]) out.push({ kind: "info", info: info[next++], row: r, at, span, hidden: false });
      at += span;
    }
  });
  return out;
}

function lines(sections: readonly Section[], empty: boolean): Child[] {
  const out: Child[] = [];
  let row = 0;
  for (const section of sections) {
    const { hidden } = section;
    if (!section.players.length && (!empty || hidden)) continue;
    // The band and its first player share a row number: the band sits above it, as in Boxes.
    out.push({ kind: "band", section, row, at: 0, span: 1, hidden });
    section.players.forEach((placed, index) => out.push({ kind: "tile", section, placed, index, row: row + index, at: 0, span: 1, hidden }));
    row += Math.max(1, section.players.length);
  }
  return out;
}

/** Three or four across: whichever lets the type be bigger on a 1440x900 screen. */
export function columnsFor(sections: readonly Section[]): 3 | 4 {
  const shown = sections.filter((s) => !s.hidden && s.players.length);
  const size = (cols: number) => {
    const all = boxes(shown, cols, [], false);
    const rows = new Set(all.map((c) => c.row)).size || 1;
    const bands = new Set(all.filter((c) => c.kind === "band").map((c) => c.row)).size;
    return Math.min(550 / cols / 145, (735 - bands * 22) / rows / 128);
  };
  return size(3) >= size(4) ? 3 : 4;
}

export function layOut(sections: readonly Section[], view: View, info: readonly Info[], { empty = false }: { empty?: boolean } = {}): Panel {
  const cols = view === "boxes" ? columnsFor(sections) : 1;
  const children = view === "boxes" ? boxes(sections, cols, info, empty) : lines(sections, empty);
  const resting = children.filter((c) => !c.hidden);
  return {
    view,
    cols,
    children,
    rows: new Set(resting.filter((c) => c.kind === "tile").map((c) => c.row)).size,
    bands: new Set(resting.filter((c) => c.kind === "band").map((c) => c.row)).size,
  };
}

export type Spot = { row: number; column: string } | null;

/**
 * The grid's rows, and each item's place in them. An open player takes a full
 * row of their own above the others in theirs, who widen to fill the space
 * they left. An item off the resting board (a lineman) is null until he's
 * open, and so is an info tile whose whole row is open: the open players need
 * the room.
 */
export function place(items: readonly Item[], cols: number, isOpen: (index: number) => boolean): { template: string; spots: Spot[] } {
  const template: string[] = [];
  const spots: Spot[] = items.map(() => null);
  const byRow = new Map<number, number[]>();
  items.forEach((item, i) => {
    const row = byRow.get(item.row);
    if (row) row.push(i);
    else byRow.set(item.row, [i]);
  });
  const line = (from: number, to: number) => `${Math.round(from) + 1} / ${Math.round(to) + 1}`;
  for (const [, row] of [...byRow].sort((a, b) => a[0] - b[0])) {
    const open = row.filter((i) => items[i].kind === "tile" && isOpen(i));
    const bands = row.filter((i) => items[i].kind === "band" && (!items[i].hidden || open.length > 0 || laterOpen(items, i, isOpen)));
    if (bands.length) {
      template.push("max-content");
      for (const i of bands) spots[i] = { row: template.length, column: line((items[i].at * TRACKS) / cols, ((items[i].at + items[i].span) * TRACKS) / cols) };
    }
    for (const i of open) {
      template.push("max-content");
      spots[i] = { row: template.length, column: line(0, TRACKS) };
    }
    const resting = row.filter((i) => items[i].kind !== "band" && !open.includes(i) && !items[i].hidden);
    if (!resting.some((i) => items[i].kind === "tile")) continue;
    template.push("minmax(min-content, 1fr)");
    // With nobody open the slots are where they rest (a gap with no info tile stays a gap); an opened player's slot is shared out.
    const slots = open.length ? resting.reduce((n, i) => n + items[i].span, 0) : cols;
    let from = 0;
    for (const i of resting) {
      const at = open.length ? from : items[i].at;
      spots[i] = { row: template.length, column: line((at * TRACKS) / slots, ((at + items[i].span) * TRACKS) / slots) };
      from += items[i].span;
    }
  }
  return { template: template.join(" "), spots };
}

/** A hidden section's band shows while any of its players is open, whichever of its rows they're in. */
function laterOpen(items: readonly Item[], band: number, isOpen: (index: number) => boolean): boolean {
  for (let i = band + 1; i < items.length && items[i].kind !== "band"; i++) if (items[i].kind === "tile" && isOpen(i)) return true;
  return false;
}
