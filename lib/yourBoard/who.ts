import { byNumber, type LivePlayer } from "@/lib/live/board";
import { baseballRoles, isPitcher } from "@/lib/live/baseball";
import { footballRoles } from "@/lib/live/football";
import { startingSections, type Placed, type Section, type Unit } from "@/lib/live/prep/sections";
import type { StatKind } from "@/lib/live/prep/stats";
import { blocksOf, type Area, type Block, type Team } from "./layout";
import { playingTime } from "./stats";

// =============================================================================
// Who goes in each group of an uploaded board. The layout says what a group
// plays ("WR", "LINE1", "START"); this reads what each player plays and hands
// them out, the first group that wants a player getting them. Players start in
// the built-in board's order (lib/live/prep/sections.ts: starters marked, then
// the roster's own), and dragging fixes the rest. Pure.
// =============================================================================

export type PlayersBlock = Extract<Block, { is: "players" }>;
export type Role = { code: string; label: string; exact: boolean };

/** What a player can be asked for by, the exact spot first: "LT" before "OL". */
type Seat = { placed: Placed; exact: string[]; general: string[]; stands: string[]; rank: number };

const words = (text: string) =>
  text
    .toUpperCase()
    .split(/[^A-Z0-9]+/)
    .filter(Boolean);

function basketballSpots(position: string): string[] {
  const text = position.toUpperCase();
  const spots = words(text).filter((w) => ["PG", "SG", "SF", "PF", "G", "F", "C", "W", "P"].includes(w));
  if (/GUARD/.test(text)) spots.push("G");
  if (/FORWARD|WING/.test(text)) spots.push("F");
  if (/CENTER|POST/.test(text)) spots.push("C");
  if (spots.some((s) => s === "PG" || s === "SG")) spots.push("G");
  if (spots.some((s) => s === "SF" || s === "PF" || s === "W")) spots.push("F");
  if (spots.includes("P")) spots.push("C");
  return spots;
}

function volleyballSpots(position: string): string[] {
  const text = position.toUpperCase();
  const found = words(text).filter((w) => ["OH", "MB", "OPP", "S", "L", "DS", "RS", "MH", "LIB"].includes(w));
  if (/SETTER/.test(text)) found.push("S");
  if (/OUTSIDE/.test(text)) found.push("OH");
  if (/MIDDLE/.test(text)) found.push("MB");
  if (/OPPOSITE|RIGHT/.test(text)) found.push("OPP");
  if (/LIBERO/.test(text)) found.push("L");
  if (/DEFENSIVE/.test(text)) found.push("DS");
  return found.map((w) => ({ RS: "OPP", MH: "MB", LIB: "L" })[w] ?? w);
}

/** The codes a player answers to, from their place on the built-in board and their position. */
function codes(sport: string, section: Section, placed: Placed): { exact: string[]; general: string[]; stands?: string[] } {
  const { player } = placed;
  switch (sport) {
    case "football": {
      const all = footballRoles(player.position);
      const exact = all.flatMap((r) => (r.label && r.label !== r.group ? [r.label === "H" ? "SLOT" : r.label] : []));
      const general = all.flatMap((r) => {
        if (r.group !== "DB") return [r.group as string];
        return ["DB", ...(r.label === "CB" || r.label === "NB" ? ["CB"] : ["S", "FS", "SS"].includes(r.label) ? ["S"] : ["CB", "S"])];
      });
      if (exact.includes("DE")) general.push("EDGE");
      return { exact, general: general.length ? general : ["OTHER"] };
    }
    case "basketball":
      return { exact: section.key === "start" ? ["START"] : ["BENCH"], general: basketballSpots(player.position) };
    case "baseball": {
      const spots: string[] = baseballRoles(player.position);
      const pitches = isPitcher(player.position);
      return {
        exact: [...(section.key === "order" ? ["LINEUP"] : section.key === "bench" ? ["BENCH"] : pitches ? ["PITCH"] : []), ...(pitches ? ["P"] : spots)],
        general: [
          ...(section.key === "pitch" ? [] : ["HIT"]),
          ...(spots.some((s) => ["1B", "2B", "3B", "SS", "IF"].includes(s)) ? ["IF"] : []),
          ...(spots.some((s) => ["LF", "CF", "RF", "OF"].includes(s)) ? ["OF"] : []),
        ],
      };
    }
    case "volleyball":
      return {
        exact: section.key === "six" ? ["SIX"] : section.key === "libero" ? ["L"] : ["BENCH"],
        general: volleyballSpots(player.position),
      };
    case "ice_hockey": {
      const goalie = section.key === "goalies";
      const defense = section.key === "pairs" || /\bL?R?D\b|DEFEN/i.test(player.position);
      return {
        exact: /^line\d$/.test(section.key) ? [section.key.toUpperCase()] : goalie ? ["G"] : section.key === "extra" ? ["EXTRA"] : ["PAIRS"],
        general: goalie ? ["G"] : defense ? ["D", "SKATER"] : ["F", "SKATER"],
        // Where they stand on their line: "C" in the middle.
        stands: words(player.position).filter((w) => ["LW", "C", "RW", "LD", "RD"].includes(w)),
      };
    }
    default:
      return { exact: [], general: [] };
  }
}

const OFFENSE = new Set(["QB", "RB", "WR", "TE", "OL", "K", "P", "LS", "KR", "PR"]);
const DEFENSE = new Set(["DL", "LB", "DB"]);

/** Whether a football player belongs to the unit that's up. No position the board can read: they could be on either. */
export function onUnit(player: Pick<LivePlayer, "position">, unit: Unit | null): boolean {
  if (!unit) return true;
  const groups = footballRoles(player.position).map((r) => r.group as string);
  return groups.length === 0 || groups.some((g) => (unit === "offense" ? OFFENSE : DEFENSE).has(g));
}

/** Everyone once, best starting place first. A two-way football player answers for the unit that's up. */
function seats(players: readonly LivePlayer[], sport: string, unit: Unit | null): Seat[] {
  const seen = new Map<string, Seat>();
  let rank = 0;
  for (const section of startingSections(players, sport)) {
    // Basketball's bench has no positions to go by: who plays the most comes first (Jed, Dec 29), and by number when nobody has.
    const bench = sport === "basketball" && section.key === "bench";
    const inTurn = bench ? [...section.players].sort((x, y) => playingTime(y, sport) - playingTime(x, sport)) : section.players;
    for (const placed of inTurn) {
      rank++;
      if (!onUnit(placed.player, unit)) continue;
      if (seen.has(placed.player.id)) continue;
      // Not from the other unit's section: a receiver who's also a corner shows what he does here.
      if (unit && section.unit && section.unit !== unit) continue;
      const { exact, general, stands = exact } = codes(sport, section, placed);
      // Someone with nothing to show yet comes after everyone who has: they start as a number and a name.
      seen.set(placed.player.id, { placed, exact, general, stands, rank: rank + (says(placed.player) ? 0 : 1000) });
    }
  }
  return [...seen.values()];
}

/** Whether there's anything on a player's box besides their name. */
export const says = (player: LivePlayer): boolean =>
  player.starter || player.lead.length > 0 || player.facts.length > 0 || Boolean(player.season?.length || player.games?.length || player.extra);

/** Codes that mean anyone. */
const ANYONE = new Set(["ALL", "ANY"]);

export type Group = Section & { block: PlayersBlock | null };

/** A name for a group its board gave none (Jed, Dec 26: "label them even if the boards don't label them"). */
const NAMES: Record<string, Record<string, string>> = {
  football: {
    QB: "Quarterbacks",
    RB: "Running backs",
    FB: "Fullbacks",
    WR: "Receivers",
    TE: "Tight ends",
    OL: "Offensive line",
    DL: "Defensive line",
    LB: "Linebackers",
    DB: "Secondary",
    CB: "Cornerbacks",
    S: "Safeties",
    K: "Kickers",
    P: "Punters",
    LS: "Long snappers",
    KR: "Kick returners",
    PR: "Punt returners",
  },
  basketball: { START: "Starters", BENCH: "Bench", ALL: "Players", G: "Guards", F: "Forwards", C: "Centers" },
  baseball: { LINEUP: "Lineup", BENCH: "Bench", PITCH: "Pitchers", P: "Pitchers", HIT: "Hitters", IF: "Infielders", OF: "Outfielders", C: "Catchers" },
  volleyball: { SIX: "Starters", L: "Libero", BENCH: "Bench", S: "Setters", OH: "Outside hitters", MB: "Middles", OPP: "Opposites", DS: "Defenders" },
  ice_hockey: {
    LINE1: "Line 1",
    LINE2: "Line 2",
    LINE3: "Line 3",
    LINE4: "Line 4",
    PAIRS: "Defense pairs",
    D: "Defense",
    F: "Forwards",
    G: "Goalies",
    EXTRA: "Extras",
    SKATER: "Skaters",
  },
};

export function groupName(sport: string, who: readonly string[]): string {
  const names = who.flatMap((code) => NAMES[sport]?.[code] ?? []);
  if (!names.length) return "Players";
  const [first, ...rest] = [...new Set(names)].slice(0, 3);
  return [first, ...rest.map((name) => name.toLowerCase())].join(", ");
}

/** A saved order's key for a group: the same on any uploaded board with the same group ("uWR"), never one of the built-in board's own. */
export const groupKey = (who: readonly string[], n: number) =>
  `u${who
    .join("")
    .replace(/[^A-Z0-9]/gi, "")
    .slice(0, 9)}${n || ""}`;

export const benchKey = (unit: Unit | null) => (unit === "offense" ? "uBenchO" : unit === "defense" ? "uBenchD" : "uBench");

const kindFor = (kinds: (StatKind | null)[]): StatKind | null => {
  const known = kinds.filter((k): k is StatKind => k !== null);
  return known.length && known.every((k) => k === known[0]) ? known[0] : null;
};

/**
 * A team's groups, in the layout's order, then its bench. Every player is in
 * exactly one. Exact spots are filled first, then the general ones, then
 * anyone, so a board with "LT" and "OL" keeps its left tackle at left tackle.
 */
export function groupsFor(page: Area, team: Team, players: readonly LivePlayer[], sport: string, unit: Unit | null): Group[] {
  const blocks = blocksOf(page).filter((b): b is PlayersBlock => b.is === "players" && b.of === team);
  const free = seats(players, sport, unit);
  const took = blocks.map((): Seat[] => []);
  const take = (wants: (seat: Seat, block: PlayersBlock) => boolean, most: (block: PlayersBlock) => number) => {
    blocks.forEach((block, i) => {
      for (const seat of [...free]) {
        if (took[i].length >= most(block)) break;
        if (!wants(seat, block)) continue;
        took[i].push(seat);
        free.splice(free.indexOf(seat), 1);
      }
    });
  };
  // Two groups that ask for the same thing (left and right receivers) share them out: each fills its own places before either takes a backup.
  const rounds = [
    (seat: Seat, block: PlayersBlock) => seat.exact.some((code) => (block.spots ?? block.who).includes(code)),
    (seat: Seat, block: PlayersBlock) => [...seat.exact, ...seat.general].some((code) => block.who.includes(code)),
    (_: Seat, block: PlayersBlock) => block.who.some((code) => ANYONE.has(code)),
  ];
  for (const wants of rounds) {
    take(wants, (block) => block.spots?.length ?? block.top);
    take(wants, () => Infinity);
  }
  const numbered = new Map<string, number>();
  const section = (key: string, name: string, list: Seat[], block: PlayersBlock | null): Group => ({
    key,
    name,
    kind: kindFor(list.map((s) => s.placed.kind)),
    labels: [],
    recent: "",
    ordered: Boolean(block?.who.includes("LINEUP")),
    first: false,
    hidden: false,
    fixed: false,
    unit: null,
    players: list.map(({ placed }) => ({ ...placed, id: placed.player.id, entry: `${key}:${who(placed.player)}` })),
    block,
  });
  const groups = blocks.map((block, i) => {
    const base = groupKey(block.who, 0);
    const n = numbered.get(base) ?? 0;
    numbered.set(base, n + 1);
    let list = took[i].sort((x, y) => x.rank - y.rank);
    if (block.order === "number") list = list.sort((x, y) => byNumber(x.placed.player, y.placed.player));
    if (block.spots) list = inSpots(list, block.spots);
    return section(groupKey(block.who, n ? n + 1 : 0), block.title ?? groupName(sport, block.who), list, block);
  });
  // A key for each of football's tabs: a team's order keeps both.
  return [...groups, section(benchKey(unit), "Bench", free, null)];
}

/** A formation's starters in its spots, left to right, then everyone behind them in the same order: spot by spot, second string, third. */
function inSpots(list: Seat[], spots: readonly string[]): Seat[] {
  const left = [...list];
  const out: Seat[] = [];
  // The slot is the third receiver: the two outside are filled first.
  const inTurn = spots.map((_, i) => i).sort((a, b) => Number(spots[a] === "SLOT") - Number(spots[b] === "SLOT"));
  while (left.length) {
    const string: (Seat | undefined)[] = spots.map(() => undefined);
    for (const i of inTurn) {
      const at = left.findIndex((s) => s.stands.includes(spots[i]));
      if (at >= 0) string[i] = left.splice(at, 1)[0];
    }
    for (const i of inTurn) {
      const spot = spots[i];
      if (string[i]) continue;
      const at = left.findIndex((s) => s.general.includes(spot) || (GENERAL[spot] ?? []).some((code) => s.general.includes(code)));
      string[i] = at < 0 ? undefined : left.splice(at, 1)[0];
    }
    if (string.every((s) => !s)) return [...out, ...left];
    // A spot nobody fits takes whoever's next, so there's no hole in the formation.
    out.push(...string.flatMap((s) => (s ? [s] : left.length ? [left.shift()!] : [])));
  }
  return out;
}

/** Whether a football or hockey position could stand in a spot. */
export function spotFits(position: string, spot: string): boolean {
  const all = footballRoles(position);
  return all.some((r) => r.label === spot || r.group === spot || (GENERAL[spot] ?? []).includes(r.group)) || words(position).includes(spot);
}

const GENERAL: Record<string, string[]> = {
  LT: ["OL"],
  LG: ["OL"],
  C: ["OL"],
  RG: ["OL"],
  RT: ["OL"],
  T: ["OL"],
  G: ["OL"],
  DE: ["DL"],
  DT: ["DL"],
  NT: ["DL"],
  EDGE: ["DL", "LB"],
  WLB: ["LB"],
  MLB: ["LB"],
  SLB: ["LB"],
  OLB: ["LB"],
  ILB: ["LB"],
  CB: ["DB"],
  NB: ["DB"],
  FS: ["DB"],
  SS: ["DB"],
  S: ["DB"],
  X: ["WR"],
  Z: ["WR"],
  SLOT: ["WR"],
  FB: ["RB"],
  HB: ["RB"],
  LW: ["F"],
  RW: ["F"],
  LD: ["D"],
  RD: ["D"],
};

const who = (player: LivePlayer) => player.who ?? `${player.last.toLowerCase()}|${player.jersey}`;
