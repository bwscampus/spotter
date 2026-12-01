import { byNumber } from "./boardPlayer";
import { isSpecialist, playsDefense, playsOffense, rolesOf, type PositionGroup, type PositionRole } from "./positions";
import type { BoardCell, BoardChip, BoardGrid, BoardHalf, BoardLayer, BoardLayout, BoardPlayer, OverlayDir, Side, TemplateId } from "./types";

// =============================================================================
// Where every box goes, for each template (docs/SPEC.md section 6 and the
// BS-T-* design files). Pure: players in, a layout out. Run once when the
// board is drawn, never while a game is being called.
//
// Football (two halves, stacked: the offense with the ball on top, the other
// team's defense below):
//   F1  Position boxes. One box per starting spot; backups are chips.
//   F2  Formation. The same starters, placed where they line up.
//   F3  Number order. Everyone on the unit by jersey, position on the box.
//
// Every other sport (two teams side by side):
//   B1  Number lookup. Everyone by jersey.
//   B2  Starters first. Starters as boxes, the bench as chips.
//   B3  Compact grid. Everyone by jersey, more boxes to a row.
// =============================================================================

// =============================================================================
// TUNING
// =============================================================================

/** A football team with fewer positions than this printed on its roster gets number order: there is no depth chart to draw. */
export const MIN_POSITIONED = 11;

/** How many start, for marking starters when the roster doesn't say. */
const STARTERS: Record<string, number> = { basketball: 5, ice_hockey: 6, volleyball: 6, baseball: 9 };

/** Number-order football boxes to a row. */
const NUMBER_ORDER_COLS = 8;

/** A court roster bigger than this gets a fourth column, so it still fits the screen. */
const BIG_COURT_ROSTER = 18;

// =============================================================================

/** One starting spot. `wants` are the exact printed positions that claim it first. */
interface Spot {
  id: string;
  group: PositionGroup;
  wants: readonly string[];
}

const spot = (id: string, group: PositionGroup, ...wants: string[]): Spot => ({ id, group, wants });

const OFFENSE_ROWS: readonly (readonly Spot[])[] = [
  [spot("LT", "OL", "LT", "T"), spot("LG", "OL", "LG", "G"), spot("C", "OL", "C"), spot("RG", "OL", "RG", "G"), spot("RT", "OL", "RT", "T"), spot("TE1", "TE"), spot("TE2", "TE")],
  [spot("RB", "RB"), spot("QB", "QB"), spot("H", "WR"), spot("X", "WR"), spot("Z", "WR")],
];

const DEFENSE_ROWS: readonly (readonly Spot[])[] = [
  [spot("DE1", "DL", "DE"), spot("DT1", "DL", "DT"), spot("DT2", "DL", "DT"), spot("DE2", "DL", "DE"), spot("OLB1", "LB", "OLB"), spot("MLB", "LB", "MLB"), spot("OLB2", "LB", "OLB")],
  [spot("CB1", "DB", "CB"), spot("CB2", "DB", "CB"), spot("FS", "DB", "FS", "S"), spot("SS", "DB", "SS", "S"), spot("NB", "DB", "NB")],
];

/** F2: each spot's row and column on an 8-column grid, as drawn in BS-T-F2. */
const FORMATION: Record<string, readonly [number, number]> = {
  H: [1, 2], QB: [1, 4], RB: [1, 5], TE2: [1, 7], X: [2, 1], LT: [2, 2], LG: [2, 3], C: [2, 4], RG: [2, 5], RT: [2, 6], TE1: [2, 7], Z: [2, 8],
  DE1: [1, 2], DT1: [1, 4], DT2: [1, 5], DE2: [1, 7], NB: [2, 1], OLB1: [2, 2], MLB: [2, 4], OLB2: [2, 7], CB1: [3, 1], SS: [3, 4], FS: [3, 5], CB2: [3, 8],
};

/** Best first: a marked starter, then whoever is named most (the stat leaders), then jersey order. */
function byDepth(a: BoardPlayer, b: BoardPlayer): number {
  return Number(b.starter) - Number(a.starter) || b.priority - a.priority || byNumber(a, b);
}

interface Ranked {
  player: BoardPlayer;
  roles: PositionRole[];
}

/** Puts a player in each starting spot. A spot nobody can fill is left out. */
function fillSpots(rows: readonly (readonly Spot[])[], pool: readonly Ranked[]): Map<string, BoardPlayer> {
  const placed = new Map<string, BoardPlayer>();
  const used = new Set<string>();
  const take = (id: string, fits: (each: Ranked) => boolean) => {
    if (placed.has(id)) return;
    const found = pool.find((each) => !used.has(each.player.key) && fits(each));
    if (!found) return;
    placed.set(id, found.player);
    used.add(found.player.key);
  };
  const spots = rows.flat();
  // First, the players whose printed position names the spot exactly.
  for (const each of spots) for (const want of each.wants) take(each.id, (ranked) => ranked.roles.some((role) => role.group === each.group && role.slot === want));
  // Then anyone printed with just the group ("OL", "DB").
  for (const each of spots) take(each.id, (ranked) => ranked.roles.some((role) => role.group === each.group && !role.slot));
  // Then anyone left in the group at all.
  for (const each of spots) take(each.id, (ranked) => ranked.roles.some((role) => role.group === each.group));
  return placed;
}

const vertical = (halfIndex: number): "d" | "u" => (halfIndex === 0 ? "d" : "u");
const horizontal = (index: number, count: number): "r" | "l" => (index + 1 > count / 2 ? "l" : "r");

function numberOrderGrid(players: readonly BoardPlayer[], halfIndex: number, maxCols: number, showPos: boolean): BoardGrid {
  const sorted = [...players].sort(byNumber);
  // A handful of players get wide boxes rather than a row of slivers.
  const cols = Math.min(maxCols, Math.max(4, sorted.length));
  return {
    cols,
    showPos,
    cells: sorted.map((player, index) => ({ key: player.key, dir: `${vertical(halfIndex)}${horizontal(index % cols, cols)}` as OverlayDir })),
  };
}

function benchChips(players: readonly Ranked[], halfIndex: number): BoardChip[] {
  return players.map((each, index) => ({
    key: each.player.key,
    role: isSpecialist(each.roles) ? each.player.pos.toUpperCase() : "",
    dir: `${vertical(halfIndex)}${index % 8 >= 4 ? "l" : "r"}` as OverlayDir,
  }));
}

/** One football unit: a team's offense or its defense. */
function footballHalf(team: readonly BoardPlayer[], side: Side, unit: "offense" | "defense", tpl: TemplateId, halfIndex: number, starters: Set<string>): BoardHalf {
  const ranked: Ranked[] = [...team].sort(byDepth).map((player) => ({ player, roles: rolesOf(player.pos) }));
  const half = { side, label: unit === "offense" ? "OFFENSE" : "DEFENSE", ball: unit === "offense" };
  const positioned = ranked.filter((each) => each.roles.length > 0).length;

  // No depth chart to draw: everyone by number, on both of the team's units.
  if (positioned < MIN_POSITIONED) {
    return { ...half, grids: [numberOrderGrid(team, halfIndex, NUMBER_ORDER_COLS, true)], bench: [], benchLabel: "" };
  }

  const onUnit = ranked.filter((each) => (unit === "offense" ? playsOffense(each.roles) : playsDefense(each.roles)));
  // Kickers, punters and snappers, and anyone printed with no position, sit under both units.
  const extras = ranked.filter((each) => isSpecialist(each.roles) || each.roles.length === 0);
  const rows = unit === "offense" ? OFFENSE_ROWS : DEFENSE_ROWS;
  const placed = fillSpots(rows, onUnit);
  for (const player of placed.values()) starters.add(player.key);

  if (tpl === "F3") {
    const everyone = [...onUnit, ...extras].map((each) => each.player);
    return { ...half, grids: [numberOrderGrid(everyone, halfIndex, NUMBER_ORDER_COLS, true)], bench: [], benchLabel: "" };
  }

  const started = new Set([...placed.values()].map((player) => player.key));
  const bench = benchChips([...onUnit.filter((each) => !started.has(each.player.key)), ...extras], halfIndex);
  const benchLabel = "BENCH + SPECIALISTS";

  if (tpl === "F2") {
    const cells: BoardCell[] = [];
    for (const each of rows.flat()) {
      const player = placed.get(each.id);
      if (!player) continue;
      const [row, col] = FORMATION[each.id];
      cells.push({ key: player.key, dir: `${vertical(halfIndex)}${horizontal(col - 1, 8)}` as OverlayDir, row, col });
    }
    return { ...half, grids: [{ cols: 8, showPos: false, cells }], bench, benchLabel };
  }

  // F1: one grid per row of spots, as wide as the spots that were filled.
  const grids: BoardGrid[] = [];
  for (const row of rows) {
    const filled = row.map((each) => placed.get(each.id)).filter((player): player is BoardPlayer => player !== undefined);
    if (filled.length === 0) continue;
    grids.push({
      cols: filled.length,
      showPos: false,
      cells: filled.map((player, index) => ({ key: player.key, dir: `${vertical(halfIndex)}${horizontal(index, filled.length)}` as OverlayDir })),
    });
  }
  return { ...half, grids, bench, benchLabel };
}

function footballLayout(players: readonly BoardPlayer[], tpl: TemplateId): BoardLayout {
  const starters = new Set<string>();
  const teamOf = (side: Side) => players.filter((player) => player.side === side);
  const layer = (poss: Side): BoardLayer => {
    const other: Side = poss === "H" ? "A" : "H";
    return { poss, halves: [footballHalf(teamOf(poss), poss, "offense", tpl, 0, starters), footballHalf(teamOf(other), other, "defense", tpl, 1, starters)] };
  };
  // The away team gets the ball first on screen. Tab flips it before the kickoff if that is wrong.
  return { direction: "column", layers: [layer("A"), layer("H")], canFlip: true, starters };
}

/** The starters of a court team: the ones marked, or the stat leaders when none are. */
function courtStarters(team: readonly BoardPlayer[], sport: string | null): BoardPlayer[] {
  const marked = team.filter((player) => player.starter);
  if (marked.length > 0) return marked;
  const count = STARTERS[sport ?? ""] ?? 5;
  return [...team].filter((player) => player.priority > 0).sort(byDepth).slice(0, count);
}

function courtHalf(team: readonly BoardPlayer[], side: Side, sport: string | null, tpl: TemplateId, index: number, starters: Set<string>): BoardHalf {
  const half = { side, label: side === "H" ? "HOME" : "AWAY", ball: false };
  // The left team's overlays grow right, the right team's grow left: toward the middle.
  const toMiddle = index === 0 ? "r" : "l";
  const starting = courtStarters(team, sport);
  for (const player of starting) starters.add(player.key);
  const sorted = [...team].sort(byNumber);

  if (tpl === "B2" && starting.length > 0) {
    const started = new Set(starting.map((player) => player.key));
    return {
      ...half,
      grids: [{ cols: 3, showPos: false, cells: [...starting].sort(byNumber).map((player) => ({ key: player.key, dir: `d${toMiddle}` as OverlayDir })) }],
      bench: sorted.filter((player) => !started.has(player.key)).map((player) => ({ key: player.key, role: "", dir: `u${toMiddle}` as OverlayDir })),
      benchLabel: "BENCH",
    };
  }

  const cols = tpl === "B3" || sorted.length > BIG_COURT_ROSTER ? 4 : 3;
  const rows = Math.ceil(sorted.length / cols);
  return {
    ...half,
    grids: [
      {
        cols,
        showPos: false,
        // The top rows open downward and the bottom rows upward, so an overlay never runs off the board.
        cells: sorted.map((player, at) => ({ key: player.key, dir: `${Math.floor(at / cols) + 1 > rows / 2 ? "u" : "d"}${toMiddle}` as OverlayDir })),
      },
    ],
    bench: [],
    benchLabel: "",
  };
}

export interface LayoutOptions {
  /** Which side of the screen the home team is on, for court sports. Right by default (Jed, Nov 30). */
  homeSide?: "left" | "right";
}

/** The default template for a sport: football's position boxes, everyone else's number lookup. */
export function defaultTemplate(sport: string | null): TemplateId {
  return sport === "football" ? "F1" : "B1";
}

/** A template only means something for its own kind of sport. Anything else falls back to the default. */
export function templateFor(sport: string | null, wanted: TemplateId | null | undefined): TemplateId {
  if (!wanted) return defaultTemplate(sport);
  return (sport === "football") === wanted.startsWith("F") ? wanted : defaultTemplate(sport);
}

export function buildLayout(sport: string | null, wanted: TemplateId | null | undefined, players: readonly BoardPlayer[], options: LayoutOptions = {}): BoardLayout {
  const tpl = templateFor(sport, wanted);
  if (sport === "football") return footballLayout(players, tpl);
  const starters = new Set<string>();
  const order: Side[] = (options.homeSide ?? "right") === "left" ? ["H", "A"] : ["A", "H"];
  const halves = order.map((side, index) => courtHalf(players.filter((player) => player.side === side), side, sport, tpl, index, starters));
  return { direction: "row", layers: [{ poss: "all", halves }], canFlip: false, starters };
}

/** Every key that has a box or a chip in a layer: who can be seen without a pop-up. */
export function keysShowing(layer: BoardLayer): Set<string> {
  const keys = new Set<string>();
  for (const half of layer.halves) {
    for (const grid of half.grids) for (const cell of grid.cells) keys.add(cell.key);
    for (const chip of half.bench) keys.add(chip.key);
  }
  return keys;
}
