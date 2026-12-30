// =============================================================================
// Where everything on an uploaded board goes (Jed, Dec 26). Given the board's
// parts and the room there is, it works out a box for each: nothing scrolls,
// nothing overlaps, and nobody is left out. plan.ts makes the parts; the board
// runs this when it's drawn, and again after every open, close and resize
// (components/live/yours/arrange.ts), voice's included, so it's on the voice
// path (TECH_RULES rule 1): plain arithmetic on what was measured.
//
// How it makes room, in order: spare space goes first to storylines, then to
// players' notes, then to team info. When there's too little, backups go down
// to a number and a name, team info to its heading, and only then starters. An
// open player takes the room they need where they are. In a window far smaller
// than a laptop's the whole board is drawn smaller, never cut.
// =============================================================================

export type Rect = { x: number; y: number; w: number; h: number };
/** chip: a number and a name. behind: the same, in the heading over the one they back up. beside: squeezed next to an open teammate. open: grown. */
export type Mode = "rest" | "chip" | "behind" | "beside" | "open";

export type PlayersZone = {
  z: "players";
  id: string;
  size: number;
  /** The heading's item. */
  band: string | null;
  /** A word at the head of the strip instead of a heading: "Bench". */
  tag: { id: string; w: number } | null;
  tiles: string[];
  /** The ones who start. */
  lead: ReadonlySet<string>;
  /** Who keeps a full place longest, when it isn't simply the first ones: a board in number order. */
  first: string[] | null;
  /** How many show in full when there's room. */
  top: number;
  /** And never more than this: the rest have nothing to show but a number and a name. */
  most: number;
  across: number;
  down: boolean;
  /** One player's height: the least that reads, and what shows their notes. */
  least: number;
  want: number;
  /** Where their notes start: a line of them needs this and a line more. */
  noted: number;
  /** Whose last name goes under their number in a box as narrow as TUCK_W, and how much taller that makes it. */
  tucks?: Record<string, number>;
  /** One player's least width. */
  wide: number;
  gap: number;
  /** A formation: `labels` are the bands over each spot (none when the row above has the same ones), `behind` who is second string there, `names` how wide their numbers and names are. */
  spots: { labels: string[]; behind: (string | null)[]; wide?: number[]; names?: number[] } | null;
  /** How wide each player's number and name are. */
  chips: Record<string, number>;
  /** Team info that may fill the end of a short last row. */
  filler: string[];
};
export type Zone =
  | { z: "rows"; of: Zone[]; size: number; gap: number }
  | { z: "cols"; of: Zone[]; size: number; gap: number }
  /** `rank`: when it gets the height it wants: 0 always, 1 storylines, 3 team info. `drops`: may go down to its heading. */
  | { z: "block"; id: string; size: number; rank: 0 | 1 | 3; stretch?: boolean; drops?: boolean; wide?: number }
  /** Where a player nobody drew (football's other unit) opens. */
  | { z: "opens"; side: string; size: number }
  | PlayersZone;

/** `head`: how tall its heading is alone, when that can be all of it. */
export type Tall = { full: number; least: number; head?: number };
export type Room = {
  width: number;
  height: number;
  /** Open players, oldest first, and whose they are. */
  open: readonly { id: string; side: string }[];
  /** An item's height at a width: all of it, and the least it can be read at. */
  tall: (id: string, width: number) => Tall;
};
export type Fit = { boxes: Map<string, Rect>; modes: Map<string, Mode>; dropped: Set<string>; zoom: number };

/** TUNING, in px. */
export const BAND_H = 22;
export const CHIP_H = 23;
/** In a box this narrow a long last name has a line of its own under the number (yours.css: 108px inside the border). */
export const TUCK_W = 110;
/** The least an open player is wide, and a teammate squeezed beside them. */
export const OPEN_W = 336;
const BESIDE_W = 86;
/** They get up to this when the open player has a comfortable width without it. */
const BESIDE_MOST = 112;
const OPEN_EASY = 420;
const BESIDE_H = 92;
const DROPPED_H = 22;
const LEAD = 1.22;
/** What a spot's name takes of its heading: "RT", "SLOT". */
const spotWidth = (zone: PlayersZone, i: number) => zone.spots!.wide?.[i] ?? 34;
/** A line of notes (plan.ts, NOTE_H). */
const LINE = 17;

const sum = (list: readonly number[]) => list.reduce((n, x) => n + x, 0);

/** Shares `total` out by `shares`, nobody under their least; when even that doesn't fit, by their leasts. */
export function spread(total: number, shares: readonly number[], least: readonly number[]): number[] {
  const need = sum(least);
  if (need >= total) return least.map((n) => (need ? (n / need) * total : total / least.length));
  const fixed = new Set<number>();
  for (;;) {
    const left = total - sum(least.filter((_, i) => fixed.has(i)));
    const weight = sum(shares.filter((_, i) => !fixed.has(i)));
    const short = shares.findIndex((share, i) => !fixed.has(i) && (share / weight) * left < least[i]);
    if (short < 0) return shares.map((share, i) => (fixed.has(i) ? least[i] : (share / weight) * left));
    fixed.add(short);
  }
}

const zonesOf = (zone: Zone): Zone[] => (zone.z === "rows" || zone.z === "cols" ? [zone, ...zone.of.flatMap(zonesOf)] : [zone]);
/** What a spot's name takes of a heading `w` wide. */
const labelIn = (zone: PlayersZone, i: number, w: number) => Math.min(spotWidth(zone, i), w * 0.4);
/** Who is behind an open starter, and so has lost the place they shared. */
const behindOf = (zone: PlayersZone, id: string) => zone.spots?.behind[zone.tiles.indexOf(id)] ?? null;
const placedIn = (zone: PlayersZone) => [...zone.tiles, ...(zone.spots?.behind.filter((id): id is string => id !== null) ?? [])];

type Row = { ids: string[]; lead: boolean };

/** Everything that holds still while heights are worked out: who's open where, and how wide each part is. */
function widthsFor(root: Zone, room: Pick<Room, "open">, width: number) {
  const zones = zonesOf(root);
  const open = new Set(room.open.map((o) => o.id));
  const drawn = new Set(zones.flatMap((zone) => (zone.z === "players" ? placedIn(zone) : [])));
  const strays = (side: string) => room.open.filter((o) => o.side === side && !drawn.has(o.id)).map((o) => o.id);
  const shown = new Map<Zone, boolean>();
  const isShown = (zone: Zone): boolean => {
    let is = shown.get(zone);
    if (is === undefined) {
      is =
        zone.z === "opens"
          ? strays(zone.side).length > 0
          : zone.z === "players"
            ? zone.tiles.length > 0 || zone.band !== null
            : zone.z === "block"
              ? true
              : zone.of.some(isShown);
      shown.set(zone, is);
    }
    return is;
  };
  const leastWidth = (zone: Zone): number => {
    switch (zone.z) {
      case "block":
        return zone.wide ?? 60;
      case "opens":
        return isShown(zone) ? OPEN_W : 0;
      case "players": {
        const n = Math.max(1, Math.min(zone.across, zone.tiles.length));
        const rest = zone.wide * n + zone.gap * (n - 1);
        return placedIn(zone).some((id) => open.has(id)) ? Math.max(OPEN_W, zone.spots ? OPEN_W + (n - 1) * (BESIDE_W + zone.gap) : 0) : Math.min(rest, OPEN_W);
      }
      case "rows":
        return Math.max(0, ...zone.of.filter(isShown).map(leastWidth));
      case "cols": {
        const parts = zone.of.filter(isShown);
        return sum(parts.map(leastWidth)) + zone.gap * Math.max(0, parts.length - 1);
      }
    }
  };
  const widths = new Map<Zone, number>();
  const assign = (zone: Zone, w: number) => {
    widths.set(zone, w);
    if (zone.z === "rows") for (const part of zone.of) assign(part, w);
    if (zone.z === "cols") {
      const parts = zone.of.filter(isShown);
      const each = spread(
        w - zone.gap * Math.max(0, parts.length - 1),
        parts.map((p) => p.size),
        parts.map(leastWidth),
      );
      parts.forEach((part, i) => assign(part, each[i]));
    }
  };
  assign(root, width);
  return { open, widths, isShown, strays, zones };
}
type Widths = ReturnType<typeof widthsFor>;

/** An open player beside their squeezed teammates, or on a line of their own when there isn't the width. */
const besideEach = (w: number, n: number, gap: number) => Math.min(BESIDE_MOST, Math.max(BESIDE_W, (w - OPEN_EASY) / (n - 1) - gap));
const besideWidth = (w: number, n: number, gap: number) => w - (n - 1) * (besideEach(w, n, gap) + gap);
const isBeside = (row: readonly string[], w: number, gap: number, open: ReadonlySet<string>) =>
  row.length > 1 && row.filter((id) => open.has(id)).length === 1 && besideWidth(w, row.length, gap) >= OPEN_W;

function rowsOf(zone: PlayersZone, kept: number): Row[] {
  const n = Math.min(kept, zone.tiles.length);
  const across = zone.spots && !zone.down ? Math.max(1, zone.tiles.length) : zone.down && zone.spots ? 1 : zone.across;
  if (zone.spots && n < zone.tiles.length) return [];
  const best = zone.first && n < zone.tiles.length ? new Set(zone.first.slice(0, n)) : null;
  const tiles = best ? zone.tiles.filter((id) => best.has(id)) : zone.tiles.slice(0, n);
  const count = Math.ceil(n / across);
  return Array.from({ length: count }, (_, r) => {
    const ids = Array.from({ length: across }, (_, c) => (zone.down ? r + c * count : r * across + c)).flatMap((i) => (i < n ? [tiles[i]] : []));
    return { ids, lead: ids.some((id) => zone.lead.has(id)) };
  });
}

/** How much everything gets, from the least up: storylines in full, a line of notes after another, all their notes, team info in full. */
const LEVELS = [0, 1, 1.1, 1.2, 1.3, 1.4, 1.5, 2, 3];

/** What has to be measured before fit() can run: every block at its width, and each open player at theirs. */
export function asks(root: Zone, room: Pick<Room, "open">, width: number): [id: string, width: number][] {
  const { widths, isShown, strays, zones, open } = widthsFor(root, room, width);
  return zones.flatMap((zone): [string, number][] => {
    const w = widths.get(zone);
    if (w === undefined || !isShown(zone)) return [];
    if (zone.z === "block") return [[zone.id, w]];
    if (zone.z === "opens") return strays(zone.side).map((id) => [id, w]);
    if (zone.z !== "players") return [];
    // In the rows it starts with, and in those it would have with everyone in full: backups come up when there's room.
    const rows = [...rowsOf(zone, zone.top), ...rowsOf(zone, zone.most)];
    return [
      ...placedIn(zone)
        .filter((id) => open.has(id))
        .flatMap((id): [string, number][] => {
          const beside = rows.filter((r) => r.ids.includes(id) && isBeside(r.ids, w, zone.gap, open)).map((r) => besideWidth(w, r.ids.length, zone.gap));
          return [w, ...new Set(beside)].map((width) => [id, width]);
        }),
      ...zone.filler.map((id): [string, number] => [id, (w - zone.gap * (zone.across - 1)) / zone.across]),
    ];
  });
}

/** Numbers and names side by side, each as wide as its name, every full line stretched to the edge. */
function pack(ids: readonly string[], chips: Record<string, number>, width: number): { id: string; x: number; w: number }[][] {
  const lines: { id: string; x: number; w: number }[][] = [];
  for (const id of ids) {
    const w = Math.min(width, chips[id] ?? 90);
    const line = lines.at(-1);
    const x = line?.at(-1) ? line.at(-1)!.x + line.at(-1)!.w : 0;
    if (line && x + w <= width + 0.5) line.push({ id, x, w });
    else lines.push([{ id, x: 0, w }]);
  }
  return lines.map((line, i) => {
    const used = line.at(-1)!.x + line.at(-1)!.w;
    const by = i < lines.length - 1 || used > width * 0.6 ? width / used : 1;
    return line.map(({ id, x, w }) => ({ id, x: x * by, w: w * by }));
  });
}

export function fit(root: Zone, room: Room): Fit {
  const at = fitAt(root, room, 1);
  if (at.over <= 0.5) return at;
  // Too small a window even so: drawn smaller, on a page that much bigger.
  let zoom = 1;
  let made = at;
  for (let i = 0; i < 4 && made.over > 0.5; i++) {
    zoom *= (room.height / zoom / (room.height / zoom + made.over)) * 0.995;
    made = fitAt(root, room, zoom);
  }
  return made;
}

function fitAt(root: Zone, room: Room, zoom: number): Fit & { over: number } {
  const [W, H] = [room.width / zoom, room.height / zoom];
  const { open, widths, isShown, strays, zones }: Widths = widthsFor(root, room, W);
  const kept = new Map<PlayersZone, number>();
  for (const zone of zones) if (zone.z === "players") kept.set(zone, zone.spots ? zone.tiles.length : Math.min(zone.top, zone.tiles.length));
  const dropped = new Set<string>();
  const wide = (zone: Zone) => widths.get(zone) ?? 0;

  // ---------------------------------------------------------------------------
  // How tall each part has to be. `level` is how much it gets of what it wants:
  // 0 the least, 1 storylines in full, 2 players' notes, 3 team info in full.
  // ---------------------------------------------------------------------------
  /** What the names that go under their numbers add to a row, at the width its boxes have at rest. */
  const tucked = (zone: PlayersZone, row: Row) => {
    const { tucks, gap } = zone;
    if (!tucks) return 0;
    const left = row.ids.filter((id) => !open.has(id));
    const most = Math.max(0, ...left.map((id) => tucks[id] ?? 0));
    if (!most) return 0;
    const seconds = zone.spots ? row.ids.filter((id) => open.has(id) && behindOf(zone, id) !== null && !open.has(behindOf(zone, id)!)).length : 0;
    // Team info at the end of a short row keeps the others from widening.
    const places = !zone.spots && zone.filler.length && left.length === row.ids.length ? zone.across : left.length + seconds;
    return (wide(zone) - gap * (places - 1)) / places <= TUCK_W ? most : 0;
  };
  const rowNeed = (zone: PlayersZone, row: Row, level: number): { height: number; grows: boolean } => {
    const w = wide(zone);
    // Between 1 and 2: a line of notes for everyone, then two.
    const lines = level > 1 && level < 2 ? Math.round((level - 1) * 10) : 0;
    const one =
      tucked(zone, row) +
      (level >= 2
        ? Math.max(zone.least, zone.want * (row.lead ? 1.1 : 1))
        : lines
          ? Math.max(zone.least, Math.min(zone.want, zone.noted + lines * LINE))
          : zone.least);
    const up = row.ids.filter((id) => open.has(id));
    if (!up.length) return { height: one, grows: true };
    if (isBeside(row.ids, w, zone.gap, open))
      return { height: Math.max(room.tall(up[0], besideWidth(w, row.ids.length, zone.gap)).full, Math.min(BESIDE_H, zone.least)), grows: false };
    const others = row.ids.length > up.length;
    const shared = up.some((id) => {
      const second = behindOf(zone, id);
      return second !== null && !open.has(second);
    });
    const under = others ? one : shared ? CHIP_H : 0;
    return { height: sum(up.map((id) => room.tall(id, w).full + zone.gap)) - (under ? 0 : zone.gap) + under, grows: others };
  };
  /**
   * The height of the headings over a formation's row. In a depth list (a line for each spot, top to bottom) they're at the
   * start of the line. Two lines when a second string's name doesn't fit beside "RT", so it's never cut (Jed, Dec 30).
   */
  const over = (zone: PlayersZone, row: Row, w: number) => {
    const { spots, gap } = zone;
    if (!spots?.labels.length || zone.down) return 0;
    const n = row.ids.length;
    const squeezed = isBeside(row.ids, w, gap, open);
    const left = row.ids.filter((id) => !open.has(id));
    const places = left.length + row.ids.filter((id) => open.has(id) && behindOf(zone, id) !== null && !open.has(behindOf(zone, id)!)).length;
    const cut = (squeezed ? row.ids : left).some((id) => {
      const i = zone.tiles.indexOf(id);
      const second = spots.behind[i];
      if (!second || open.has(second)) return false;
      const each = !squeezed ? (w - gap * (places - 1)) / places : open.has(id) ? besideWidth(w, n, gap) : besideEach(w, n, gap);
      return (spots.names?.[i] ?? 0) > each - labelIn(zone, i, each);
    });
    return cut ? 2 * BAND_H : BAND_H;
  };
  const stripOf = (zone: PlayersZone) => {
    const rows = rowsOf(zone, kept.get(zone)!);
    const inFull = new Set(rows.flatMap((row) => row.ids));
    const band = zone.spots && rows.length ? new Set(zone.spots!.behind.filter((id): id is string => id !== null)) : new Set<string>();
    const rest = placedIn(zone).filter((id) => !inFull.has(id) && !band.has(id));
    const up = placedIn(zone).filter((id) => !inFull.has(id) && open.has(id));
    const down = rest.filter((id) => !open.has(id));
    const { tag } = zone;
    const lines = tag && down.length ? pack([tag.id, ...down], { ...zone.chips, [tag.id]: tag.w }, wide(zone)) : pack(down, zone.chips, wide(zone));
    return { rows, up, lines };
  };
  const strips = new Map<PlayersZone, ReturnType<typeof stripOf>>();
  const strip = (zone: PlayersZone) => {
    let had = strips.get(zone);
    if (!had) strips.set(zone, (had = stripOf(zone)));
    return had;
  };
  const above = (zone: PlayersZone) => (zone.band ? BAND_H : 0);
  const need = (zone: Zone, level: number): number => {
    if (!isShown(zone)) return 0;
    switch (zone.z) {
      case "block": {
        if (dropped.has(zone.id)) return room.tall(zone.id, wide(zone)).head ?? DROPPED_H;
        const tall = room.tall(zone.id, wide(zone));
        return level >= zone.rank ? tall.full : tall.least;
      }
      case "opens":
        return sum(strays(zone.side).map((id) => room.tall(id, wide(zone)).full + 4)) - 4;
      case "players": {
        const { rows, up, lines } = strip(zone);
        const parts = [
          ...rows.map((row) => rowNeed(zone, row, level).height + over(zone, row, wide(zone))),
          ...up.map((id) => room.tall(id, wide(zone)).full),
          ...(lines.length ? [lines.length * CHIP_H] : []),
        ];
        return above(zone) + sum(parts) + Math.max(0, zone.gap) * Math.max(0, parts.length - 1);
      }
      case "rows": {
        const parts = zone.of.filter(isShown);
        return sum(parts.map((part) => need(part, level))) + zone.gap * Math.max(0, parts.length - 1);
      }
      case "cols":
        return Math.max(0, ...zone.of.map((part) => need(part, level)));
    }
  };

  // ---------------------------------------------------------------------------
  // Too much for the page: what gives way first (see the top of the file).
  // ---------------------------------------------------------------------------
  const tallest = (parts: readonly Zone[]) => parts.reduce((a, b) => (need(b, 0) > need(a, 0) ? b : a));
  /** How ready a part is to give up a row; null when it has nothing left to give. */
  const gives = (zone: Zone): number | null => {
    if (!isShown(zone)) return null;
    if (zone.z === "rows" || zone.z === "cols") {
      const each = (zone.z === "rows" ? zone.of : [tallest(zone.of)]).map(gives).filter((n) => n !== null);
      return each.length ? Math.max(...each) : null;
    }
    if (zone.z === "block") return zone.drops && !dropped.has(zone.id) ? 50 : null;
    if (zone.z === "opens") return null;
    const { rows } = strip(zone);
    if (!rows.length) return null;
    return rows.at(-1)!.lead ? rows.length : 100 + rows.length;
  };
  const give = (zone: Zone): boolean => {
    if (zone.z === "rows" || zone.z === "cols") {
      const parts = zone.z === "rows" ? zone.of.filter((part) => gives(part) !== null) : [tallest(zone.of)];
      // Between equals the later one: kickers before a secondary.
      const best = parts.reverse().sort((a, b) => gives(b)! - gives(a)!)[0];
      return best ? give(best) : false;
    }
    if (zone.z === "block") return Boolean(zone.drops) && !dropped.has(zone.id) && Boolean(dropped.add(zone.id));
    if (zone.z === "opens" || !strip(zone).rows.length) return false;
    kept.set(zone, zone.spots ? 0 : (strip(zone).rows.length - 1) * zone.across);
    strips.delete(zone);
    return true;
  };
  for (let guard = 0; guard < 500 && need(root, 0) > H; guard++) if (!give(root)) break;

  // Room to spare: backups with a line of their own again, a row at a time, the shortest group first.
  for (let again = true; again;) {
    again = false;
    const more = [...kept].filter(([zone, n]) => n < zone.most && !zone.spots).sort((a, b) => a[1] / a[0].across - b[1] / b[0].across);
    for (const [zone, n] of more) {
      kept.set(zone, Math.min(zone.most, n + zone.across));
      strips.delete(zone);
      if (need(root, 3) <= H) {
        again = true;
        break;
      }
      kept.set(zone, n);
      strips.delete(zone);
    }
  }

  // ---------------------------------------------------------------------------
  // Everything's place
  // ---------------------------------------------------------------------------
  const boxes = new Map<string, Rect>();
  const modes = new Map<string, Mode>();
  const put = (id: string, x: number, y: number, w: number, h: number, mode?: Mode) => {
    boxes.set(id, { x, y, w, h });
    if (mode) modes.set(id, mode);
  };
  /** How much of the spare height a part takes: players by their rows, everything else none. */
  const weight = (zone: Zone): number => {
    if (!isShown(zone)) return 0;
    if (zone.z === "rows") return sum(zone.of.map(weight));
    if (zone.z === "cols") return Math.max(...zone.of.map(weight));
    if (zone.z === "players") return zone.size * sum(strip(zone).rows.map((row) => (rowNeed(zone, row, 0).grows ? (row.lead ? LEAD : 1) : 0)));
    return zone.z === "block" && zone.stretch ? 0.01 : 0;
  };
  const place = (zone: Zone, x: number, y: number, h: number): void => {
    if (!isShown(zone)) return;
    const w = wide(zone);
    switch (zone.z) {
      case "block": {
        const { full, head = DROPPED_H } = room.tall(zone.id, w);
        put(zone.id, x, y, w, dropped.has(zone.id) ? head : zone.stretch ? h : Math.min(h, full));
        return;
      }
      case "opens": {
        let top = y;
        for (const id of strays(zone.side)) {
          const { full } = room.tall(id, w);
          put(id, x, top, w, full, "open");
          top += full + 4;
        }
        return;
      }
      case "cols": {
        let left = x;
        for (const part of zone.of.filter(isShown)) {
          place(part, left, y, h);
          left += wide(part) + zone.gap;
        }
        return;
      }
      case "rows": {
        const parts = zone.of.filter(isShown);
        const room = h - zone.gap * (parts.length - 1);
        const needs = LEVELS.map((level) => parts.map((part) => need(part, level)));
        let step = 0;
        while (step < LEVELS.length - 1 && sum(needs[step + 1]) <= room + 0.01) step++;
        const base = needs[step];
        // What's left goes toward the next step from the top, one part after another: a few whole boxes say more than all
        // of them cut short, and a player's row that can't have a whole line of notes gets none of it.
        let left = Math.max(0, room - sum(base));
        const next = needs[step + 1];
        const whole = LEVELS[step] >= 1 && LEVELS[step] < 2;
        const more = parts.map((_, i) => {
          const wants = next ? next[i] - base[i] : 0;
          const takes = wants <= left + 0.01 ? wants : whole ? 0 : left;
          left -= takes;
          return takes;
        });
        const weights = parts.map(weight);
        const total = sum(weights);
        let top = y;
        parts.forEach((part, i) => {
          const height = base[i] + more[i] + (total > 0 ? (weights[i] / total) * left : 0);
          place(part, x, top, height);
          top += height + zone.gap;
        });
        return;
      }
      case "players":
        placePlayers(zone, x, y, w, h);
    }
  };

  const placePlayers = (zone: PlayersZone, x: number, y: number, w: number, h: number) => {
    const { gap } = zone;
    const { rows, up, lines } = strip(zone);
    let top = y;
    if (zone.band) {
      put(zone.band, x, top, w, BAND_H);
      top += BAND_H;
    }
    const least = rows.map((row) => rowNeed(zone, row, 0));
    const share = rows.map((row, i) => (least[i].grows ? (row.lead ? LEAD : 1) : 0));
    // A line of notes at a time, and only when every starter's row (then every other row) can have one: half a line shows nothing.
    let spare = Math.max(0, h - need(zone, 0));
    const more = rows.map(() => 0);
    for (let again = true; again;) {
      again = false;
      for (const lead of [true, false]) {
        const those = rows.flatMap((row, r) =>
          row.lead === lead && least[r].grows && zone.least + more[r] + LINE <= Math.max(zone.want, zone.least) + 0.5 ? [r] : [],
        );
        if (!those.length || those.length * LINE > spare) continue;
        for (const r of those) more[r] += LINE;
        spare -= those.length * LINE;
        again = true;
      }
    }
    const total = sum(share);
    rows.forEach((row, r) => {
      const height = least[r].height + more[r] + (total ? (share[r] / total) * spare : 0);
      const head = over(zone, row, w);
      let at = top + head;
      const n = zone.spots ? row.ids.length : zone.across;
      const upHere = row.ids.filter((id) => open.has(id));
      const each = (w - gap * (n - 1)) / n;
      let widthsHere: number[];
      let y0 = at;
      let ids = row.ids;
      let rowHeight = height;
      const squeezed = isBeside(row.ids, w, gap, open);
      if (squeezed) {
        widthsHere = row.ids.map((id) => (open.has(id) ? besideWidth(w, row.ids.length, gap) : besideEach(w, row.ids.length, gap)));
      } else {
        // On lines of their own, with the headings over the ones who are left.
        if (upHere.length) y0 = top;
        for (const id of upHere) {
          const { full } = room.tall(id, w);
          put(id, x, y0, w, full, "open");
          y0 += full + gap;
          rowHeight -= full + gap;
        }
        ids = row.ids.filter((id) => !open.has(id));
        if (upHere.length) {
          rowHeight = zone.spots && !ids.length ? CHIP_H : rowHeight;
          at = y0 + head;
          y0 = at;
        }
        if (zone.spots && !ids.length) {
          const seconds = upHere.map((id) => behindOf(zone, id)).filter((id): id is string => id !== null && !open.has(id));
          seconds.forEach((id, i) => put(id, x + (i * w) / seconds.length, y0, w / seconds.length, CHIP_H, "chip"));
        }
        // A short last row: team info fills it, else its players widen.
        const seconds = zone.spots && ids.length ? upHere.filter((id) => behindOf(zone, id) !== null && !open.has(behindOf(zone, id)!)) : [];
        const missing = upHere.length || zone.spots ? 0 : n - ids.length;
        const fillers = missing > 0 ? zone.filler.slice(0, missing) : [];
        if (fillers.length) {
          const left = x + ids.length * (each + gap);
          const span = (w - ids.length * (each + gap) - gap * (fillers.length - 1)) / fillers.length;
          fillers.forEach((id, i) => put(id, left + i * (span + gap), y0, span, rowHeight));
          widthsHere = ids.map(() => each);
        } else {
          const places = ids.length + seconds.length;
          const wide = (w - gap * (places - 1)) / places;
          widthsHere = ids.map(() => wide);
          // An open starter's second string keeps the spot meanwhile.
          seconds.forEach((id, i) => {
            const left = x + (ids.length + i) * (wide + gap);
            const spot = zone.tiles.indexOf(id);
            if (head) put(zone.spots!.labels[spot], left, at - head, wide, head);
            put(behindOf(zone, id)!, left, y0, wide, rowHeight, "chip");
          });
        }
      }
      let left = x;
      ids.forEach((id, i) => {
        if (zone.spots && zone.down && !open.has(id)) listed(zone, id, left, y0, widthsHere[i], rowHeight);
        else put(id, left, y0, widthsHere[i], rowHeight, open.has(id) ? "open" : squeezed ? "beside" : "rest");
        if (head) spot(zone, id, left, at - head, widthsHere[i], head);
        left += widthsHere[i] + gap;
      });
      top += head + height + gap;
    });
    for (const id of up) {
      const { full } = room.tall(id, w);
      put(id, x, top, w, full, "open");
      top += full + gap;
    }
    for (const line of lines) {
      for (const chip of line) put(chip.id, x + chip.x, top, chip.w, CHIP_H, chip.id === zone.tag?.id ? undefined : "chip");
      top += CHIP_H;
    }
  };
  /** A spot's band: what it is, and who is behind them, on a line of their own when the names need it. */
  const spot = (zone: PlayersZone, id: string, x: number, y: number, w: number, h: number) => {
    const i = zone.tiles.indexOf(id);
    const { labels, behind } = zone.spots!;
    const second = behind[i];
    put(labels[i], x, y, w, h);
    if (!second || open.has(second)) return;
    const label = h > BAND_H ? 0 : labelIn(zone, i, w);
    put(second, x + label, y + h - BAND_H, w - label, BAND_H, "behind");
  };
  /** A line of a depth list: the spot, who starts, who's behind them. */
  const listed = (zone: PlayersZone, id: string, x: number, y: number, w: number, h: number) => {
    const i = zone.tiles.indexOf(id);
    const { labels, behind } = zone.spots!;
    const label = labels.length ? 34 : 0;
    if (label) put(labels[i], x, y, label, h);
    const second = behind[i] !== null && !open.has(behind[i]!) ? behind[i] : null;
    const first = second ? (w - label) * 0.56 : w - label;
    put(id, x + label, y, first, h, "rest");
    if (second) put(second, x + label + first, y, w - label - first, h, "chip");
  };

  place(root, 0, 0, H);
  return { boxes, modes, dropped, zoom, over: Math.max(0, need(root, 0) - H) };
}
