import type { Placed, Section } from "./sections";

// =============================================================================
// Where everything goes on a team's panel (Jed, Dec 22). The panel is one CSS
// grid, and every band and player is a direct child of it, so a player keeps
// their own element (and stays open) when they're dragged, when the view
// changes, or when a neighbour opens.
//
// - layOut: which row and slot each thing rests in. React draws from it.
// - place: the grid lines for that, given who's open and how much room there
//   is. React uses it with nobody open; the board's writer runs it again on
//   every open, close and resize (components/live/prep/arrange.ts) and writes
//   the result to the DOM, so it is on the voice path (TECH_RULES rule 1):
//   plain arithmetic.
// - resize: how tall each section is after the line between two of them is
//   dragged (Jed, Dec 30).
// =============================================================================

export type View = "boxes" | "rows";
export type Item = {
  kind: "band" | "tile";
  row: number;
  at: number;
  span: number;
  hidden: boolean;
  /** How long a player's surname is, in average letters (nameRoom). */
  len?: number;
  /** A band's: how tall its section's rows are beside the others' (1). 0: down to numbers and names. */
  weight?: number;
};
export type Child =
  ({ kind: "band"; section: Section } & Omit<Item, "kind">) | ({ kind: "tile"; section: Section; placed: Placed; index: number } & Omit<Item, "kind">);
export type Panel = { cols: number; children: Child[] };

/** The grid's columns: 3 and 4 across both divide it, and fine enough to pack small names by their length. */
export const TRACKS = 60;

/**
 * Boxes: a section starts on its own row, unless sections may `share` one and
 * all of it fits in the space the last one left (a quarterback beside the
 * running backs). What's still empty at the end of a row stays empty, so every
 * box is one size (Jed, Dec 30). `empty`: sections with nobody in them show
 * their band (while someone is being dragged).
 */
function boxes(sections: readonly Section[], { cols, share }: Grid, empty: boolean): Child[] {
  type Row = { bands: { section: Section; at: number; span: number }[]; tiles: { section: Section; placed: Placed; index: number }[]; hidden: boolean };
  const rows: Row[] = [];
  for (const section of sections) {
    const tiles = section.players.map((placed, index) => ({ section, placed, index }));
    if (!tiles.length && (!empty || section.hidden)) continue;
    const last = rows.at(-1);
    if (share && last && !section.hidden && tiles.length && last.tiles.length && tiles.length <= cols - last.tiles.length) {
      const before = last.tiles.at(-1)!.section;
      if (!last.bands.length) last.bands.push({ section: before, at: 0, span: 0 });
      const beside = last.bands.at(-1)!;
      beside.span = last.tiles.length - beside.at;
      last.bands.push({ section, at: last.tiles.length, span: tiles.length });
      last.tiles.push(...tiles);
      continue;
    }
    for (let i = 0; i < Math.max(1, tiles.length); i += cols)
      rows.push({ bands: i ? [] : [{ section, at: 0, span: cols }], tiles: tiles.slice(i, i + cols), hidden: section.hidden });
  }
  const out: Child[] = [];
  rows.forEach((row, r) => {
    // The row's last band runs to its end.
    const end = row.bands.at(-1);
    if (end) end.span = cols - end.at;
    const hidden = row.hidden;
    for (const band of row.bands) out.push({ kind: "band", row: r, hidden, ...band });
    row.tiles.forEach((tile, at) => out.push({ kind: "tile", row: r, at, span: 1, hidden, ...tile }));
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

export type Grid = { cols: 3 | 4; share: boolean };

/** TUNING, in px: a box narrower than this cuts a long surname. */
const NAME_WIDTH = 120;

/**
 * Three or four across, and whether short sections share a row: whichever lets
 * the type be bigger on a 1440x900 screen, where a panel is `width` across. When it's all the same, fewer
 * across and a row for each section.
 */
export function gridFor(sections: readonly Section[], width = 550): Grid {
  const shown = sections.filter((s) => !s.hidden && s.players.length);
  const size = (grid: Grid) => {
    const all = boxes(shown, grid, false);
    const rows = new Set(all.map((c) => c.row)).size || 1;
    const bands = new Set(all.filter((c) => c.kind === "band").map((c) => c.row)).size;
    return Math.min(width / grid.cols / 145, (735 - bands * 22) / rows / 128);
  };
  const grids: Grid[] = (width / 4 < NAME_WIDTH ? ([3] as const) : ([3, 4] as const)).flatMap((cols) => [
    { cols, share: false },
    { cols, share: true },
  ]);
  return grids.reduce((best, grid) => (size(grid) > size(best) + 0.01 ? grid : best));
}

export function layOut(sections: readonly Section[], view: View, { empty = false, width }: { empty?: boolean; width?: number } = {}): Panel {
  const grid = gridFor(sections, width);
  const cols = view === "boxes" ? grid.cols : 1;
  const children = view === "boxes" ? boxes(sections, grid, empty) : lines(sections, empty);
  return { cols, children };
}

export type Spot = { row: number; column: string } | null;

/** What there is to fit in: the panel's size, and how tall each open player is, in px. Without it everyone just shares the panel. */
export type Room = { view: View; width: number; height: number; open: (index: number) => number };

/** One section as it was fitted: its bands, how many rows it has, how many keep their numbers and how tall, and what its small lines take with their gaps. */
type Made = { bands: number[]; rows: number; kept: number; row: number | null; small: number };

export type Placing = {
  template: string;
  spots: Spot[];
  /** Down to a number and a surname, to make room. */
  small: boolean[];
  band: number;
  gap: number;
  /** How tall the rows of each item's section are, for the ones that keep their numbers. Null: none do, or no height was given. */
  tall: (number | null)[];
  runs: Made[];
  /** How much still doesn't fit with everyone small. */
  over: number;
};

/**
 * TUNING, in px (the type's 13px floor sets them: prep.css). `full`: the least a box or a row takes with its numbers.
 * `small`: with only a number and a surname. `across`: how many small ones go side by side, the most readable first;
 * PACKED is as many as their names leave room for.
 */
const PACKED = Infinity;
const SIZES = {
  boxes: { full: 66, small: 24, across: (cols: number) => [3, 4, PACKED].filter((n) => n >= cols) },
  rows: { full: 23, small: 23, across: () => [3, 4, PACKED] },
};
type Step = { band: number; gap: Record<View, number>; small?: number };
const BAND = { band: 20, gap: { boxes: 4, rows: 0 } };
/** A small one's width, in px at the smallest type: the number and the edges, and each letter (prep.css). */
const SMALL_WIDTH = { number: 36, letter: 6.7 };
/** The last step before a panel is over: thinner bands and no air. */
const THIN = { band: 17, gap: { boxes: 2, rows: 0 } };
/** The last step before the whole panel is drawn smaller: the lines of names closer together, their type the same. */
const TIGHT = { band: 16, gap: { boxes: 1, rows: 0 }, small: 19 };

/** A section's rows (or two short sections' one shared row) under their bands. `split`: a shared row given a band each, so everything in it takes the whole width. */
type Run = { bands: number[]; rows: { at: number[]; open: number[] }[]; shared: boolean; split?: boolean };

function runsOf(items: readonly Item[], isOpen: (index: number) => boolean): Run[] {
  const byRow = new Map<number, number[]>();
  items.forEach((item, i) => {
    const row = byRow.get(item.row);
    if (row) row.push(i);
    else byRow.set(item.row, [i]);
  });
  const runs: Run[] = [];
  for (const [, row] of [...byRow].sort((a, b) => a[0] - b[0])) {
    const bands = row.filter((i) => items[i].kind === "band");
    const tiles = row.filter((i) => items[i].kind !== "band");
    const open = tiles.filter((i) => items[i].kind === "tile" && isOpen(i));
    const resting = tiles.filter((i) => !open.includes(i) && !items[i].hidden);
    if (bands.length > 1) {
      const under = bands.map((b) => (i: number) => items[i].at >= items[b].at && items[i].at < items[b].at + items[b].span);
      // Everyone of one section is open, like the only quarterback: the others would spread out under a band that isn't theirs.
      if (under.some((mine) => !resting.some((i) => items[i].kind === "tile" && mine(i)))) {
        bands.forEach((b, k) => runs.push({ bands: [b], rows: [{ at: resting.filter(under[k]), open: open.filter(under[k]) }], shared: false, split: true }));
        continue;
      }
    }
    if (bands.length || !runs.length) runs.push({ bands, rows: [], shared: bands.length > 1 });
    runs.at(-1)!.rows.push({ at: resting, open });
  }
  // Off the resting board, a section shows only while one of its players is open.
  return runs.filter((run) => run.rows.some((row) => row.open.length) || !run.bands.length || run.bands.some((i) => !items[i].hidden));
}

/**
 * The grid's rows, and each item's place in them. Nothing scrolls (Jed, Dec
 * 23), so it's worked out from the height there is. An open player takes a
 * full row of their own above the others in theirs, who widen to fill the
 * space they left. The rest share what's left; when that's less than their
 * numbers need, the last rows of the longest sections go down to a number and
 * a surname, side by side, until it fits: backups before starters. An item off
 * the resting board is null until he's open. A section the announcer made taller
 * or shorter (`weight`) takes that much more or less than an even share, never
 * under what its numbers need; at 0 all of it is numbers and surnames.
 */
export function place(items: readonly Item[], cols: number, isOpen: (index: number) => boolean, room?: Room): Placing {
  const runs = runsOf(items, isOpen);
  const view = room?.view ?? "boxes";
  const size = SIZES[view];
  const players = (run: Run, r: number) => run.rows[r].at.filter((i) => items[i].kind === "tile");
  const smallIn = (run: Run, from: number) => run.rows.slice(from).flatMap((_, r) => players(run, from + r));

  /** Small ones in rows, each at its share of the row or its name's length, whichever is wider. Columns are in tracks. */
  const pack = (tiles: number[], across: number): { tile: number; from: number; to: number }[][] => {
    const least = across === PACKED ? 0 : TRACKS / across;
    const wide = (i: number) =>
      Math.min(TRACKS, Math.max(least, room?.width ? Math.ceil(((SMALL_WIDTH.number + (items[i].len ?? 0) * SMALL_WIDTH.letter) / room.width) * TRACKS) : 0));
    const packed: { tile: number; from: number; to: number }[][] = [];
    for (const tile of tiles) {
      const row = packed.at(-1);
      const from = row?.at(-1)?.to ?? 0;
      if (row && from + wide(tile) <= TRACKS) row.push({ tile, from, to: from + wide(tile) });
      else packed.push([{ tile, from: 0, to: wide(tile) }]);
    }
    // Every row but the last is stretched to the panel's edge.
    return packed.map((row, r) => {
      const by = r < packed.length - 1 ? TRACKS / row.at(-1)!.to : 1;
      return row.map(({ tile, from, to }) => ({ tile, from: from * by, to: to * by }));
    });
  };

  type Try = { band: number; gap: number; line: number; across: number; kept: number[]; rows: number; fixed: number };
  /** Everything but the rows that keep their numbers, and how many of those there are. */
  const measure = ({ band, gap, line, across, kept }: Omit<Try, "rows" | "fixed">): Try => {
    let [fixed, rows] = [-gap, 0];
    runs.forEach((run, k) => {
      if (run.bands.length) fixed += band + gap;
      run.rows.forEach((row, r) => {
        for (const i of row.open) fixed += (room?.open(i) ?? 0) + gap;
        if (r < kept[k] && players(run, r).length) rows++;
      });
      const small = smallIn(run, kept[k]);
      if (small.length) fixed += (run.shared ? 1 : pack(small, across).length) * (line + gap);
    });
    return { band, gap, line, across, kept, rows, fixed };
  };
  const needs = (t: Try) => t.fixed + t.rows * (size.full + t.gap);
  const weights = runs.map((run) => (run.bands.length ? (items[run.bands[0]].weight ?? 1) : 1));
  const all = runs.map((run, k) => (weights[k] === 0 ? 0 : run.rows.length));
  const tryWith = (step: Step, across: number): Try => {
    const base = { band: step.band, gap: step.gap[view], line: step.small ?? size.small, across };
    const keep = (from: Try, at: number, by: 1 | -1) => measure({ ...base, kept: from.kept.map((n, k) => (k === at ? n + by : n)) });
    let now = measure({ ...base, kept: [...all] });
    while (room && room.height > 0 && needs(now) > room.height) {
      // The deepest row goes first, the later section's when two are as deep.
      let pick = -1;
      now.kept.forEach((n, k) => {
        if (n > 0 && (pick < 0 || n >= now.kept[pick])) pick = k;
      });
      if (pick < 0) break;
      now = keep(now, pick, -1);
    }
    // Then back up while there's room: a line with one small player on it is as tall as the row it replaced. The shortest section first, by its best player.
    for (let again = room !== undefined && room.height > 0 && needs(now) <= room.height; again;) {
      again = false;
      for (const k of now.kept.map((_, i) => i).sort((a, b) => now.kept[a] - now.kept[b])) {
        if (now.kept[k] === all[k]) continue;
        const more = keep(now, k, 1);
        if (needs(more) > room!.height) continue;
        now = more;
        again = true;
        break;
      }
    }
    return now;
  };
  const steps = size.across(cols).flatMap((n): [Step, number][] => [
    [BAND, n],
    [THIN, n],
  ]);
  steps.push([TIGHT, PACKED]);
  let chosen = tryWith(...steps[0]);
  if (room && room.height > 0)
    for (const step of steps.slice(1)) {
      if (needs(chosen) <= room.height) break;
      const next = tryWith(...step);
      // In Rows the tightest line saves 4px, which isn't worth taking one player's numbers for.
      if (step[0] === TIGHT && view === "rows" && runs.some((run, k) => smallIn(run, next.kept[k]).length === 1)) break;
      chosen = next;
    }
  const { band, gap, line: lineOf, kept, rows, fixed } = chosen;
  const heights = room && room.height > 0 && rows ? share(room.height - fixed - rows * gap, size.full, weights, kept) : runs.map(() => null);

  const template: string[] = [];
  const spots: Spot[] = items.map(() => null);
  const small = items.map(() => false);
  const line = (from: number, to: number) => `${Math.round(from) + 1} / ${Math.round(to) + 1}`;
  const add = (track: string) => template.push(track);
  // With nobody keeping their numbers, the small ones share the space instead.
  const uneven = weights.some((w, k) => w !== 1 && kept[k] > 0);
  const track = (k: number) => (uneven ? `minmax(${room ? size.full : 0}px, ${Math.max(1, Math.round(weights[k] * 100))}fr)` : "minmax(0, 1fr)");
  const smallTrack = rows ? `${lineOf}px` : `minmax(${room ? lineOf : 0}px, 1fr)`;
  runs.forEach((run, k) => {
    if (run.bands.length) {
      const row = add(`${band}px`);
      // Two sections on one row: each band stays over its own players when one of them opens and the others widen.
      const under = run.bands.map((b) => {
        const rest = run.shared ? run.rows[0].at.filter((i) => items[i].at >= items[b].at && items[i].at < items[b].at + items[b].span) : [];
        return rest.reduce((n, i) => n + items[i].span, 0);
      });
      const follow = run.shared && run.rows[0].open.length > 0;
      const slots = follow ? under.reduce((n, m) => n + m, 0) : cols;
      let from = 0;
      run.bands.forEach((i, b) => {
        const [at, span] = run.split ? [0, cols] : follow ? [from, under[b]] : [items[i].at, items[i].span];
        spots[i] = { row, column: line((at * TRACKS) / slots, ((at + span) * TRACKS) / slots) };
        from += under[b];
      });
    }
    const open = (r: number) => {
      for (const i of run.rows[r].open) spots[i] = { row: add("max-content"), column: line(0, TRACKS) };
    };
    /** One row where people rest. With nobody open the slots are where they rest (a gap stays a gap); an opened player's slot is shared out. */
    const rest = (at: number[], shareOut: boolean, track: string) => {
      const row = add(track);
      const slots = shareOut ? at.reduce((n, i) => n + items[i].span, 0) : cols;
      let from = 0;
      for (const i of at) {
        const left = shareOut ? from : items[i].at;
        spots[i] = { row, column: line((left * TRACKS) / slots, ((left + items[i].span) * TRACKS) / slots) };
        from += items[i].span;
      }
    };
    run.rows.forEach((row, r) => {
      open(r);
      if (r < kept[k] && players(run, r).length) rest(row.at, row.open.length > 0 || Boolean(run.split), track(k));
    });
    const down = smallIn(run, kept[k]);
    for (const i of down) small[i] = true;
    if (run.shared && down.length) rest(down, true, smallTrack);
    else
      for (const packed of pack(down, chosen.across)) {
        const row = add(smallTrack);
        for (const { tile, from, to } of packed) spots[tile] = { row, column: line(from, to) };
      }
  });
  const tall = items.map((): number | null => null);
  runs.forEach((run, k) => {
    for (const i of [...run.bands, ...run.rows.flatMap((row) => row.at)]) tall[i] = kept[k] ? heights[k] : null;
  });
  return {
    template: template.join(" "),
    spots,
    small,
    band,
    gap,
    tall,
    runs: runs.map((run, k) => {
      const down = smallIn(run, kept[k]);
      const lines = !down.length ? 0 : run.shared ? 1 : pack(down, chosen.across).length;
      return { bands: run.bands, rows: run.rows.length, kept: kept[k], row: kept[k] ? heights[k] : null, small: lines * (lineOf + gap) };
    }),
    over: room && room.height > 0 ? Math.max(0, needs(chosen) - room.height) : 0,
  };
}

/** Row heights for `total` px shared by weight, none under `least`: what the browser makes of the tracks above. */
function share(total: number, least: number, weights: readonly number[], rows: readonly number[]): number[] {
  const held = new Set<number>();
  for (;;) {
    const free = rows.map((n, k) => (held.has(k) ? 0 : n * weights[k]));
    const left = total - rows.reduce((sum, n, k) => sum + (held.has(k) ? n * least : 0), 0);
    const each = left / (free.reduce((sum, n) => sum + n, 0) || 1);
    const short = rows.flatMap((n, k) => (n && !held.has(k) && weights[k] * each < least - 0.01 ? [k] : []));
    if (!short.length) return rows.map((_, k) => (held.has(k) ? least : weights[k] * each));
    short.forEach((k) => held.add(k));
  }
}

/** TUNING: with no room between "all numbers" and "all names", how far a line is dragged (px) before one side goes down to names. */
const NUDGE = 24;

/**
 * The line over a section dragged `by` px (Jed, Dec 30): what the section above
 * gains the one below loses, like a window's edge, and nobody else moves. A
 * section stops where its numbers would be cut; dragged well past that, it goes
 * down to numbers and surnames. Answers each band's new weight, or null when
 * there's nothing above to take from.
 */
export function resize(
  items: readonly Item[],
  cols: number,
  isOpen: (index: number) => boolean,
  room: Room,
  at: number,
  by: number,
): Map<number, number> | null {
  const now = place(items, cols, isOpen, room);
  const k = now.runs.findIndex((run) => run.bands.includes(at));
  if (k < 1 || !now.runs[k - 1].bands.length) return null;
  const pair = [now.runs[k - 1], now.runs[k]] as const;
  const { full } = SIZES[room.view];
  const names = (run: Made) => {
    const down = place(
      items.map((item, i) => (run.bands.includes(i) ? { ...item, weight: 0 } : item)),
      cols,
      isOpen,
      room,
    );
    return down.runs.find((other) => other.bands[0] === run.bands[0])?.small ?? 0;
  };
  const area = (run: Made) => run.kept * ((run.row ?? 0) + now.gap) + run.small;
  const [least, tiny] = [pair.map((run) => run.rows * (full + now.gap)), pair.map(names)];
  const total = area(pair[0]) + area(pair[1]);
  const want = area(pair[0]) + by;
  // [above, below] in px; 0 is down to names.
  let made: [number, number];
  if (least[0] + least[1] <= total) {
    const [low, high] = [least[0], total - least[1]];
    if (want < (low + tiny[0]) / 2) made = [0, total - tiny[0]];
    else if (total - want < (least[1] + tiny[1]) / 2) made = [total - tiny[1], 0];
    else {
      const above = Math.min(high, Math.max(low, want));
      made = [above, total - above];
    }
  } else if (by <= -NUDGE) made = [0, total - tiny[0]];
  else if (by >= NUDGE) made = [total - tiny[1], 0];
  else return new Map();
  // One px per this much weight, from a section that isn't changing: so it doesn't.
  const others = now.runs.filter((run) => !pair.includes(run) && run.row !== null).map((run) => run.row! / (items[run.bands[0]]?.weight ?? 1));
  const unit = others.length ? Math.min(...others) : 100;
  return new Map(
    pair.flatMap((run, i) => {
      const weight = made[i] === 0 ? 0 : Math.max(0.05, Math.round(((made[i] / run.rows - now.gap) / unit) * 1000) / 1000);
      return run.bands.map((band) => [band, weight] as const);
    }),
  );
}
