import { byNumber, nameRoom, type LivePlayer, type LiveTeam } from "@/lib/live/board";
import type { MatchupRow } from "@/lib/live/prep/info";
import type { BoardOrder, TeamOrders } from "@/lib/live/prep/order";
import { inOrder, startingSections, stillOn, type Placed, type Unit } from "@/lib/live/prep/sections";
import { boardOf, type RailStory } from "@/lib/storylines/types";
import { noteParts, noteWords } from "./contents";
import { BAND_H, TUCK_W, type PlayersZone, type Tall, type Zone } from "./fit";
import { infoFor, matchupRows, type Info } from "./info";
import { blocksOf, fillBlank, type Area, type Block, type BoardLayout, type Face, type Fact, type Look, type Team } from "./layout";
import { SAYS_ITSELF, labelsOf, playingTime, restStats, statParts, telling, type Stat } from "./stats";
import { groupsFor, says, spotFits, type Group } from "./who";

// =============================================================================
// An uploaded board's layout with two real teams in it: every piece to draw
// (Item), and how they sit (Zone, for fit.ts). One item has one id, and a
// player is on the board exactly once. Pure: the board, the upload's preview
// and the tests all use it.
// =============================================================================

export type Side = "home" | "away";

export type Item =
  | { is: "team"; id: string; team: LiveTeam; shows: Extract<Block, { is: "team" }>["shows"]; unit: Unit | null }
  | { is: "band"; id: string; side: Side; group: Group; face: Face | null; columns: string[] | null; template: string | null }
  | { is: "spot"; id: string; side: Side; label: string; second: boolean; listed: boolean }
  /** The word at the head of a strip of backups: "Bench". */
  | { is: "tag"; id: string; side: Side; group: Group }
  | {
      is: "tile";
      id: string;
      side: Side;
      placed: Placed;
      group: Group | null;
      face: Face;
      lead: boolean;
      turn: number | null;
      size: Size;
      columns: string[] | null;
      template: string | null;
      dress: Dress;
      stacked: boolean;
    }
  /** `team`: whose they are, or null for a board saved with one box for both. */
  | { is: "stories"; id: string; title: string; team: LiveTeam | null; stories: readonly RailStory[] }
  | { is: "matchup"; id: string; title: string; rows: MatchupRow[] }
  /** `parts`: one team's, or both teams' of the same kind, each named. */
  | { is: "info"; id: string; title: string; parts: InfoPart[]; named: boolean }
  | { is: "line"; id: string; side: Side; team: LiveTeam; infos: Info[] }
  | { is: "chips"; id: string; side: Side; team: LiveTeam; pairs: [string, string][] }
  | { is: "field"; id: string; side: Side; spots: { spot: string; player: LivePlayer }[]; pitcher: LivePlayer | null }
  | { is: "list"; id: string; side: Side; title: string; players: LivePlayer[]; across: number };

export type InfoPart = { team: LiveTeam; infos: Info[] };

/** `n`: which of the layout's blocks it was drawn for, counted from 0 (edit.ts). */
export type Drawn = Item & { n?: number; spare?: boolean; kinds?: Fact[] };
export type Plan = { zone: Zone; items: Drawn[] };

export type Teams = { away: LiveTeam; home: LiveTeam; ball: Side };

/** Which team fills the layout's "a" and "b", and in football which unit: the offense with the ball, the defense against it. */
export function cast(sport: string, { away, home, ball }: Teams): Record<Team, { team: LiveTeam; unit: Unit | null }> {
  if (sport !== "football") return { a: { team: away, unit: null }, b: { team: home, unit: null } };
  const [has, stops] = ball === "away" ? [away, home] : [home, away];
  return { a: { team: has, unit: "offense" }, b: { team: stops, unit: "defense" } };
}

/** A team's groups in the announcer's own order. */
export const groupsOf = (layout: BoardLayout, who: Team, team: LiveTeam, unit: Unit | null, order: BoardOrder | null): Group[] =>
  inOrder(groupsFor(layout.page, who, team.players, layout.sport, unit), order) as Group[];

// -----------------------------------------------------------------------------
// How big a player is at rest, in px, by what they show (yours.css draws the same sizes)
// -----------------------------------------------------------------------------

const rows = (n: number, across: number) => Math.ceil(n / across);
/** Storylines side by side: three on a strip across the whole board, two when a team's half has a lot of them, else one to a line. */
export const storyColumns = (width: number, count: number) => (width > 900 ? 3 : width > 620 && count > 4 ? 2 : 1);

/** About how wide the board's numbers are: condensed, at `size` px. */
const figures = (text: string, size: number) =>
  [...text].reduce((w, c) => w + (/[.,:'|]/.test(c) ? 0.22 : /[-/ ]/.test(c) ? 0.34 : /[%WMmw+]/.test(c) ? 0.68 : 0.48), 0) * size;
/** And 13px words: a label in capitals, or a name. */
const words13 = (text: string) => [...text].reduce((w, c) => w + (/[ .,:'il|]/.test(c) ? 3.8 : /[A-Z%MWmw]/.test(c) ? 9 : 7.2), 0);

/** How wide a note is on one line, in px: 13px, its marked words bold. */
export const noteWidth = (note: string) =>
  Math.ceil(noteParts(note).reduce((w, { text, mark }) => w + words13(text) * (mark ? 0.98 : 0.92) + (mark && mark !== "bold" ? 6 : 0), 0));

/** What a group's players show at rest, worked out once for all of them so their boxes and rows line up. */
export type Dress = {
  /** Where the pronunciation goes: with the name, or on the line under it. */
  say: "name" | "under";
  /** Stats said in a line: how many lines they take, and in a row the width they all keep, in px. */
  lines: 1 | 2;
  line: number | null;
  /** A one-line row whose stats take the room a note would have had. */
  bare?: boolean;
  /** Every player's numbers stand in these columns. Null: each shows their own. */
  labels: string[] | null;
  /** The columns' widths, as CSS. */
  cells: string | null;
  /** In a row, the share of it the name gets, as a percent. */
  who: number;
  /** A number's own cell goes across the top of the box, where one beside the name would leave it no room. */
  strip: boolean;
};

/** The numbers a face makes room for: what its players have, not what the board had columns for. */
export function shownStats(group: Pick<Group, "players">, face: Face, sport: string): number {
  return Math.max(0, ...group.players.slice(0, 30).map((placed) => telling(restStats(placed, face, sport), sport).length));
}

const NAME_SIZE = { condensed: 0.5 * 24, wide: 0.66 * 20, plain: 0.62 * 19 };
/** The page may be drawn on a narrower screen than it's planned for: 1280 for 1440. */
const NARROW = 0.88;
/** The number at the head of a row, with the gap after it. */
const NUMBER_W = 50;
/** A box this narrow stacks the number, first and last names beside a list of stats. */
const STACKED_W = 215;
/** A box this narrow has its number cell across the top, STRIP_H tall (yours.css). A list of stats beside the name takes as much again. */
const STRIP_W = 162;
const STRIP_H = 25;
/** How wide a line of stats is: 13.5px bold, each with its comma. */
const lineWidth = (stats: readonly Stat[]) => statParts(stats).reduce((w, part) => w + words13(part) * 1.03 + 8, 0);
/** One line rows say everything beside the name: "MOREAU Jaylen 6-2 Sr. mor-OH". */
export const isOneLine = (face: Face, look: Look) =>
  face.shape === "row" && face.form === "line" && face.at !== "under" && !face.bar && (face.slim || look.first !== "above");

/** Whether a grid of stats shows every number whole in a box this wide. One that can't is drawn as a list, never with its numbers cut off. */
function gridFits(group: Pick<Group, "players">, face: Face, sport: string, box: number): boolean {
  const labels = labelsOf(group.players, face, sport);
  const cols = Math.min(labels.length, 4);
  const need = (label: string) =>
    words13(label) + 17 + Math.max(0, ...group.players.map((p) => figures(restStats(p, face, sport).find((s) => s.label === label)?.value ?? "", 15)));
  const widths = Array.from({ length: cols }, (_, c) => Math.max(...labels.filter((_, i) => i % cols === c).map(need)));
  return widths.reduce((n, w) => n + w, 0) <= box - 16;
}

type GroupDress = Omit<Dress, "say"> & {
  /** Whose pronunciation doesn't fit beside their name. */
  under: ReadonlySet<string>;
  /** Whose stats fit on one line in a group that has two. */
  short: ReadonlySet<string>;
  stacked: boolean;
};

function dressGroup(group: Pick<Group, "players">, face: Face, look: Look, sport: string, across: number, wide: number, who?: number): GroupDress {
  const table = face.shape === "row" && face.form === "columns";
  const aligned = table || face.form === "grid" || (face.shape === "row" && face.at !== "under" && face.form !== "line");
  const labels = face.shape !== "name" && aligned ? labelsOf(group.players, face, sport) : null;
  const longest = (label: string, size: number) =>
    Math.max(0, ...group.players.map((p) => figures(restStats(p, face, sport).find((s) => s.label === label)?.value ?? "", size)));
  let cells: string | null = null;
  if (labels?.length && !table) {
    if (face.form === "grid") {
      const cols = Math.min(labels.length, face.shape === "row" ? 3 : 4);
      const widths = Array.from({ length: cols }, (_, c) =>
        Math.max(...labels.filter((_, i) => i % cols === c).map((label) => words13(label) + 7 + longest(label, 15) + 10)),
      );
      cells = widths.map((w) => (face.shape === "row" ? `${Math.round(w)}px` : `minmax(0, ${Math.round(w)}fr)`)).join(" ");
    } else if (face.form === "strip") {
      // `--tight`, set on a narrow row, draws the figures in to 17px so its notes keep a readable width.
      const column = (label: string, size: number, gap: number) => Math.round(Math.max(words13(label), longest(label, size)) + gap);
      cells = labels
        .map((label) => {
          const width = column(label, 21, 9);
          return face.shape === "row" ? `calc(${width}px - var(--tight, 0) * ${width - column(label, 17, 6)}px)` : `${width}px`;
        })
        .join(" ");
    }
  }
  const last = (p: LivePlayer) => p.last.length * NAME_SIZE[look.name];
  const given = (p: LivePlayer) => (look.first === "none" ? 0 : look.first === "with" ? p.first.length * NAME_SIZE[look.name] : words13(p.first)) + 6;
  const say = (p: LivePlayer) => (p.respelling ? words13(p.respelling) + 6 : 0);
  const over = look.first === "above" && !isOneLine(face, look);
  const all = group.players.map((p) => p.player);
  const most = (of: (p: LivePlayer) => number) => Math.max(0, ...all.map(of));
  const line = isOneLine(face, look);
  const bio =
    face.bar || !face.bio.length
      ? 0
      : words13(
          face.bio
            .map((b) => ({ position: "RB", year: "Sr.", height: "6-10", weight: "205", home: "San Diego, Calif.", from: "Weston", hands: "R/R" })[b])
            .join("  "),
        ) + 8;
  const box = (wide * NARROW) / across;
  const stacked = face.shape === "box" && face.form === "list" && face.at === "beside" && wide / across < STACKED_W;
  const strip = look.number === "cell" && face.shape === "box" && (stacked || box <= STRIP_W + (face.at === "beside" ? 86 : 0));
  const cell = look.number === "cell" && !strip;
  const need = line
    ? most((p) => last(p) + given(p) + say(p)) + bio
    : over
      ? most((p) => Math.max(last(p), given(p) + say(p) + (face.bio.includes("position") ? 30 : 0)))
      : most((p) => (table ? last(p) + given(p) + say(p) : Math.max(last(p) + given(p), say(p))));
  // Stats in a line: on two when one won't hold them, and in a row all as wide as the longest, so what follows lines up.
  const says = face.form === "line" && !face.bar && face.shape !== "name" ? most((p) => lineWidth(shownOf(p, group, face, sport))) : 0;
  // On one line the numbers come before the class and height: the name keeps its own width and gives up the rest.
  const left = line && says ? Math.max(need - bio, wide * NARROW - NUMBER_W - 30 - says) : Infinity;
  const share =
    who ?? Math.round(Math.min(line || (table && !over && most(say) > 0) ? 44 : 36, Math.max(14, ((Math.min(need, left) + 10) / wide) * 100)) * 10) / 10;

  const beside = face.at === "beside";
  const tail = wide * NARROW * (1 - share / 100) - NUMBER_W - 18;
  const full = face.shape === "row" ? tail : box - 16 - (cell ? 56 : 0);
  const lines = !beside && says > full ? 2 : 1;
  const short = new Set(lines === 2 ? all.filter((p) => lineWidth(shownOf(p, group, face, sport)) <= full).map((p) => p.id) : []);
  const lineAt = says && beside ? Math.round(Math.min(says + 4, face.shape === "row" ? wide * (line ? 0.6 : 0.4) : box * 0.5)) : null;

  // A one-line row with no room left for a note after its stats: the stats get all of it.
  const bare = line && lineAt !== null && wide * NARROW * (1 - share / 100) - NUMBER_W - 27 - says < 72;

  // Beside the name there's what the number and the stats leave.
  const room =
    face.shape === "row"
      ? table && isWideTable(face, labels)
        ? Infinity
        : table && face.at === "before"
          ? (wide * NARROW - 60 - 40 * (labels?.length ?? 0)) / 2.25
          : (wide * NARROW * share) / 100
      : box - (cell ? 74 : strip ? 16 : 54) - (beside ? (lineAt ?? (face.form === "list" ? 86 : 0)) : 0);
  const extra = face.shape === "row" && over && face.bio.includes("position") ? 24 : 0;
  const under = new Set(
    line || face.shape === "name"
      ? []
      : all.filter((p) => p.respelling && (stacked || (over ? given(p) : last(p) + given(p)) + say(p) + extra > room)).map((p) => p.id),
  );
  return { under, short, stacked, labels, cells, who: share, lines, line: lineAt, bare, strip };
}
const shownOf = (player: LivePlayer, group: Pick<Group, "players">, face: Face, sport: string) =>
  telling(
    restStats(
      group.players.find((p) => p.player === player)!,
      face,
      sport,
    ),
    sport,
  );

/**
 * `least` is what a player always gets: their number, name and stats. `extra` is their bio and second stat line, the first
 * to go; `base` is everything over their notes, so the rest of a box is notes; `top` is a row's name, and what's under it
 * is bio (dress, below).
 */
export type Size = {
  least: number;
  want: number;
  wide: number;
  base: number;
  extra: number;
  top: number | null;
  /** A box's stats that wrap: how many rows of them are counted in `base`, and how tall one is. */
  wraps?: { rows: number; tall: number };
  /** Px of their pronunciation's line that the number has. */
  beside?: number;
  /** How much taller their name makes a box as narrow as TUCK_W, where it goes under the number. */
  tuck?: number;
  /** How wide their notes are in a place `w` wide: `share` of it, `less` some px. */
  notes: { share: number; less: number };
};

export const NOTE_H = 17;

export function sizeOf(
  face: Face,
  look: Look,
  stats: number,
  across: number,
  /** `under`: someone in the group has their pronunciation on its own line. */
  { under: said, stacked, lines, line, who, strip }: Pick<Dress, "lines" | "line" | "who" | "strip"> & { under: boolean; stacked: boolean } = UNSIZED,
): Size {
  const inBox = { share: 1, less: 16 + (look.number === "cell" && !strip ? 56 : 0) };
  if (face.shape === "name") return { least: 28, want: across >= 5 ? 48 : 34, wide: across >= 5 ? 74 : 92, base: 28, extra: 0, top: null, notes: inBox };
  const over = look.first === "above" && !isOneLine(face, look);
  const name = over ? 38 : 26;
  const bar = face.bar ? 19 : 0;
  const under = said ? NOTE_H : 0;
  const notes = face.notes + (face.last ? 1 : 0);
  if (face.shape === "row") {
    const top = bar + 2 + name;
    if (face.form === "columns") {
      const tall = Math.max(name, face.second ? 36 : 27) + 2;
      return stats >= WIDE_TABLE && face.at !== "before"
        ? { least: tall, want: tall + NOTE_H * Math.min(2, notes) + 2, wide: 300, base: tall + 1, extra: 0, top: null, notes: { share: 1, less: 60 } }
        : {
            least: tall,
            want: Math.max(tall, 6 + NOTE_H * Math.min(3, notes)),
            wide: 300,
            base: 4,
            extra: 0,
            top,
            notes: face.at === "before" ? { share: 0.55, less: 34 * stats + 60 } : { share: 1 - who / 100, less: 40 * stats + 70 },
          };
    }
    const beside = face.at !== "under";
    const numbers = !stats ? 0 : face.form === "grid" ? rows(stats, 3) * 16 : face.form === "list" ? stats * 19 : face.form === "line" ? 18 * lines : 37;
    const least = bar + Math.max(name + under, numbers) + 2;
    const second = !beside && face.second ? 18 : 0;
    const base = bar + 4 + (beside ? 0 : numbers) + second;
    const used = line ?? (!beside ? 0 : face.form === "grid" ? 270 : face.form === "list" ? 86 : stats * 46);
    const bio = isOneLine(face, look) || face.bar || !face.bio.length ? 0 : NOTE_H;
    return {
      least,
      want: Math.max(least, top + under + bio, base + NOTE_H * Math.min(4, notes)),
      wide: 300,
      base,
      extra: 0,
      top,
      notes: { share: 1 - who / 100, less: NUMBER_W + 18 + (used ? used + 9 : 0) },
    };
  }
  const cell = look.number === "cell" && !strip ? 58 : 0;
  const beside = face.at === "beside" && stats > 0;
  // The whole name on one line, then the number with the bio beside it.
  const below = isBelow(face, look, stacked);
  const head = stacked ? 27 + name : below ? 26 + 37 : Math.max(name, NUMBER_H[look.number] ?? 0);
  const numbers = !stats
    ? 0
    : face.form === "grid"
      ? rows(stats, 4) * 18
      : face.form === "line"
        ? 18 * (beside ? 1 : lines)
        : face.form === "list"
          ? stats * 19
          : 37 * (stats > 7 ? 2 : 1);
  const top = (strip ? STRIP_H : 0) + bar + (beside ? Math.max(head, numbers) : head + numbers) + (below ? 0 : under);
  const extra = (face.bio.length && !face.bar && !under && !below ? NOTE_H : 0) + (face.second ? 18 : 0);
  const least = top + 10;
  const wide = Math.max(cell + 104, stacked ? 150 : beside ? 172 : face.form === "strip" ? Math.min(stats, 7) * 32 + 16 : 118);
  return {
    least,
    want: least + extra + Math.min(6, notes * 1.6) * NOTE_H,
    wide,
    base: least,
    extra,
    top: null,
    beside: below ? 44 : 0,
    ...(stats && !beside && face.form === "line" ? { wraps: { rows: lines, tall: 18 } } : {}),
    ...(stats && !beside && face.form === "strip" ? { wraps: { rows: stats > 7 ? 2 : 1, tall: 37 } } : {}),
    notes: inBox,
  };
}
const UNSIZED: NonNullable<Parameters<typeof sizeOf>[4]> = { under: false, stacked: false, lines: 1, line: null, who: 30, strip: false };

/** With this many columns, a table's notes go on a line under the numbers. */
export const WIDE_TABLE = 6;
export const isWideTable = (face: Face, columns: readonly string[] | null) => columns !== null && columns.length >= WIDE_TABLE && face.at !== "before";

/** A whole name in big type goes over the number, with the bio beside it. Not with a list of stats beside them. */
export const isBelow = (face: Face, look: Look, stacked: boolean) =>
  look.first === "with" && look.number !== "cell" && face.shape === "box" && face.at !== "beside" && !stacked;

/** What fits in a player's box at rest, from its height (and whether it's narrow enough for a long name to go under the number), so nothing has to be measured: lines of notes, whether the bio stays, and lines of bio under a row's name. */
export function dress(size: Size, tall: number, said = 1, width = Infinity): { room: number; lines: number; lean: boolean; sub: number; say: number } {
  const height = tall - (width <= TUCK_W ? (size.tuck ?? 0) : 0);
  // A pronunciation on two lines, when there's the height for both; else it waits for the open player, whole.
  const say = said === 1 || height >= size.least + (said - 1) * NOTE_H - 0.5 ? said : 0;
  const more = (say - 1) * NOTE_H;
  const lean = height < size.least + more + size.extra - 0.5;
  const room = height - size.base - more - (lean ? 0 : size.extra);
  return {
    say,
    lean,
    room,
    lines: Math.max(0, Math.floor((room + 0.5) / NOTE_H)),
    sub: size.top === null ? 2 : Math.max(0, Math.floor((height - size.top + 0.5) / NOTE_H)),
  };
}

/** How much taller a long last name makes a narrow box, on a line or two of its own under the number (yours.css, TUCK_W). */
function tuckOf(player: LivePlayer, face: Face, look: Look, stacked: boolean): number {
  const room = nameRoom(player.last);
  if (face.shape !== "box" || look.first !== "above" || look.number === "cell" || stacked || isOneLine(face, look) || !player.first || room <= 8.5) return 0;
  return (NUMBER_H[look.number] ?? 30) + (room > 12 ? 25 : 20) - Math.max(38, NUMBER_H[look.number] ?? 0);
}

/** How many lines a pronunciation takes on a line of its own in a box `width` wide, broken at its hyphens (yours.css, .yb-say). */
export function sayLines(size: Size, width: number, says: string): number {
  if (!says || size.top !== null) return 1;
  const room = (width * size.notes.share - size.notes.less - (size.beside ?? 0)) / SAY_W;
  let [lines, left] = [1, room];
  for (const part of says.split(/(?<=[- ])/)) {
    if (part.length > left && left < room) [lines, left] = [lines + 1, room];
    left -= part.length;
  }
  // Half a pronunciation says it wrong: one that needs a third line waits for the open player, whole.
  return lines > 2 ? Infinity : lines;
}
/** A letter of it at its smallest, in the narrow face. */
const SAY_W = 6.5;

/** A number drawn taller than the name beside it, and a table's column for one drawn wider than its figures (yours.css). */
const NUMBER_H: Partial<Record<Look["number"], number>> = { block: 36, circle: 36, box: 39 };
const NUMBER_COL: Partial<Record<Look["number"], number>> = { block: 46, cell: 54, box: 40 };

/** A table's columns, as wide as what's in them, so its heading and every row line up. */
export function templateOf(group: Pick<Group, "players">, columns: readonly string[], face: Face, look: Look, sport: string, who: number): string {
  const stats = columns
    .map((label) => {
      const second = face.second ? 15 : 0;
      const values = group.players.map((p) => restStats(p, face, sport).find((s) => s.label === label)?.value ?? "");
      return `minmax(0, ${Math.round(Math.max(words13(label), second * 2, ...values.map((v) => figures(v, 19))) + 5)}px)`;
    })
    .join(" ");
  const number = NUMBER_COL[look.number] ?? 38;
  if (face.at === "before") return `${stats} ${number}px minmax(0, 1fr) minmax(0, 1.25fr)`;
  return columns.length < WIDE_TABLE ? `${number}px minmax(0, ${who}%) ${stats} minmax(0, 1fr)` : `${number}px minmax(0, 1fr) ${stats}`;
}

/** "Guard/Forward" is "G/F" at rest, where there's no room for the words. */
export const shortSpot = (position: string) => position.replace(/\b(Guard|Forward|Center)\b/gi, (word) => word[0].toUpperCase());

/** A number and a name's width, with one stat when the group shows them. */
export function chipWidth(player: LivePlayer, stat: string | null): number {
  const wide = (player.last.match(/[mwMW]/g)?.length ?? 0) * 3.2;
  return Math.round(28 + (player.jersey.length > 2 ? 8 : 0) + player.last.length * 8 + wide + (stat ? stat.length * 6.6 + 8 : 0) + 10);
}

/** The least a second string's number and name take in the heading of their spot, in its narrow face. */
export const behindWidth = (player: LivePlayer): number => Math.round(27 + (player.jersey.length > 2 ? 7 : 0) + nameRoom(player.last) * 6.2);

/** The one number that says how much a backup does ("41 car"), else what they play. */
export function chipStat(placed: Placed, face: Face, sport: string): string | null {
  const stats = restStats(placed, face, sport);
  // Games played say less about a backup than anything else the board shows.
  const first = stats.find(({ label }) => !/^(GP|GS|GP[/-]GS)$/i.test(label)) ?? stats[0];
  // With no numbers, what they play.
  if (!first) return shortSpot(placed.position) || null;
  return SAYS_ITSELF.test(first.label) ? first.value : `${first.value} ${first.label.toLowerCase()}`;
}

/** How much someone plays, for who keeps a full place on a board in number order: starters, then minutes, points or games. */
function use(placed: Placed, sport: string): number {
  return (placed.player.starter ? 1e6 : 0) + (playingTime(placed, sport) || placed.player.lead.length);
}

const FIELD = ["P", "C", "1B", "2B", "3B", "SS", "LF", "CF", "RF", "DH"];

// -----------------------------------------------------------------------------

export function planBoard(
  saved: BoardLayout,
  teams: Teams,
  { groups, rail, orders, width = 1424 }: { groups: Record<Team, Group[]>; rail: readonly RailStory[]; orders?: TeamOrders; width?: number },
): Plan {
  const layout = fillBlank(saved);
  const { sport, look } = layout;
  const who = cast(sport, teams);
  const items: Plan["items"] = [];
  let drawing: number | undefined;
  const blocks = blocksOf(layout.page);
  const at = new Map(blocks.map((block, i) => [block, i]));
  /** `spare`: team info in an empty spot among the players, which isn't the players' box. `kinds`: what a table made of several boxes holds. */
  const add = (item: Item, { spare = false, kinds }: { spare?: boolean; kinds?: Fact[] } = {}) => {
    const infos = item.is === "info" ? item.parts.flatMap((part) => part.infos) : item.is === "line" ? item.infos : [];
    items.push({ ...item, n: spare ? undefined : drawing, spare, kinds: kinds ?? [...new Set(infos.map((info) => info.kind))] });
    return item.id;
  };

  // Team info: what each block asks for by name first, so "everything else" is only what's left.
  const used: Record<Team, Set<string>> = { a: new Set(), b: new Set() };
  const unitOf = (side: Side) => (who.a.team.side === side ? who.a.unit : who.b.unit);
  const infos = new Map<Block, { of: Team; info: Info }[]>();
  const sides = (block: Extract<Block, { is: "facts" }>): Team[] => (block.of === "both" ? (who.a.team === teams.away ? ["a", "b"] : ["b", "a"]) : [block.of]);
  const collect = (block: Extract<Block, { is: "facts" }>, shows: readonly Fact[]) => {
    const found = sides(block).flatMap((of) => infoFor(who[of].team, shows, sport, who[of].unit, used[of]).map((info) => ({ of, info })));
    infos.set(block, [...(infos.get(block) ?? []), ...found]);
  };
  // What a team's bar or the matchup already says isn't said again in a card.
  for (const block of blocks) {
    if (block.is !== "team") continue;
    if (block.shows.includes("coach")) used[block.of].add("coach");
  }
  const compared = blocks.some((b) => b.is === "matchup") ? matchupRows(teams.away, teams.home, { away: unitOf("away"), home: unitOf("home") }) : null;
  if (compared) for (const key of ["a", "b"] as const) for (const card of ["stats", ...compared.spent[who[key].team.side]]) used[key].add(card);
  const facts = blocks.filter((b) => b.is === "facts");
  for (const block of facts)
    collect(
      block,
      block.shows.filter((s) => s !== "rest"),
    );
  // A grid's short last row is where boards put their team boxes: they go there before any card is made for them.
  const spares: Record<Team, Info[]> = { a: [], b: [] };
  for (const t of ["a", "b"] as const) {
    const holes = blocks
      .filter((b) => b.is === "players" && b.of === t)
      .reduce((n, b, i) => n + (b.is === "players" && groups[t][i] ? holesIn(b, groups[t][i]) : 0), 0);
    if (!holes || (layout.only && !layout.spares)) continue;
    spares[t] = infoFor(who[t].team, ["stats", "results", "leaders"], sport, who[t].unit, new Set(used[t])).slice(0, holes);
    for (const info of spares[t]) used[t].add(info.key);
  }
  for (const block of facts) if (block.shows.includes("rest")) collect(block, ["rest"]);

  const many = (of: Team) => blocks.filter((b) => b.is === "players" && b.of === of).length;
  const faceFor = (of: Team): Face => {
    const faces = blocks.flatMap((b) => (b.is === "players" && b.of === of && b.face.shape !== "name" ? [b] : []));
    return (faces.sort((x, y) => y.top - x.top)[0] ?? blocks.find((b) => b.is === "players"))?.face ?? PLAIN;
  };

  // Rows of one width give the name the same share, whichever group they're in, so every column on the page lines up.
  const shares = new Map<string, number>();
  const shareOf = (face: Face, room: number) => `${face.shape}${face.form === "line"}${Math.round(room)}`;
  const measure = (area: Area, wide: number): void => {
    if ("rows" in area) return area.rows.forEach((part) => measure(part, wide));
    if ("cols" in area) {
      const total = area.cols.reduce((n, part) => n + part.size, 0);
      return area.cols.forEach((part) => measure(part, (wide * part.size) / total));
    }
    const { block } = area;
    if (block.is !== "players" || block.face.shape !== "row") return;
    const own = blocks.filter((b) => b.is === "players" && b.of === block.of);
    const group = groups[block.of][own.indexOf(block)];
    if (!group?.players.length) return;
    const key = shareOf(block.face, wide);
    shares.set(key, Math.max(shares.get(key) ?? 0, dressGroup(group, block.face, look, sport, 1, wide).who));
  };
  measure(layout.page, width);

  const players = (block: Extract<Block, { is: "players" | "bench" }>, of: Team, group: Group, size: number, room: number, quiet: boolean): Zone => {
    const { side } = who[of].team;
    const bench = block.is === "bench";
    const said: Face = bench ? { ...faceFor(of), blanks: [] } : block.face;
    const table = !bench && said.shape === "row" && said.form === "columns";
    const across = bench ? 3 : Math.min(block.across, Math.max(1, group.players.length));
    const face: Face =
      said.shape === "box" && said.form === "grid" && !gridFits(group, said, sport, (room * NARROW) / across) ? { ...said, form: "list" } : said;
    const spots0 = bench ? null : block.spots;
    const down = !bench && block.flow === "down";
    const { under, short, stacked, ...dressed } = dressGroup(group, face, look, sport, spots0 && down ? 2 : across, room, shares.get(shareOf(face, room)));
    const below = isBelow(face, look, stacked);
    const columns = table ? dressed.labels : null;
    const n = dressed.labels?.length ?? shownStats(group, face, sport);
    const size0 = sizeOf(face, look, n, across, { under: under.size > 0, stacked, ...dressed });
    const { want, wide } = size0;
    const listed = Boolean(spots0) && down;
    const least = listed ? 25 : size0.least;
    // The line kept for pronunciations is a line of notes for someone without one.
    const sizeFor = ({ player }: Placed): Size => {
      const { id } = player;
      const free =
        (under.size > 0 && size0.top === null && !under.has(id) && !(face.bio.length && !face.bar) && !below ? NOTE_H : 0) + (short.has(id) ? 18 : 0);
      const tuck = listed ? 0 : tuckOf(player, face, look, stacked);
      return free || tuck ? { ...size0, base: size0.base - free, ...(tuck ? { tuck } : {}) } : size0;
    };
    const template = columns ? templateOf(group, columns, face, look, sport, dressed.who) : null;
    const id = (placed: Placed) => `${side}:${placed.player.id}`;
    const spots = !bench && block.spots ? block.spots.slice(0, Math.max(1, group.players.length)) : null;
    const starting = spots ? group.players.slice(0, spots.length) : group.players;
    const behind = spots ? secondString(group.players.slice(spots.length), spots) : [];
    const deep = spots ? group.players.slice(spots.length).filter((p) => !behind.includes(p)) : [];
    // A formation's spots are its headings (Jed, Dec 26: every separate position is labeled).
    // Starters on a gray ground are told apart from the bench already.
    const shaded = !bench && look.shade && !block.title && !table && group.block?.who.every((w) => w === "START" || w === "BENCH");
    const hasBand = !bench && !spots && !shaded && (many(of) > 1 || table || Boolean(block.title));
    group.players.forEach((placed, i) =>
      add({
        is: "tile",
        id: id(placed),
        side,
        placed,
        group,
        face,
        lead: placed.player.starter || Boolean(spots && i < spots.length),
        turn: null,
        size: sizeFor(placed),
        columns,
        template,
        dress: { ...dressed, say: under.has(placed.player.id) ? "under" : "name" },
        stacked,
      }),
    );
    const gap = look.joined && !spots ? -1 : 4;
    const numbered = !bench && block.order === "number";
    // Someone with nothing to show stays a number and a name, unless they were dragged in among the others.
    const telling = group.players.map((p) => says(p.player));
    const most = !telling.includes(true) ? group.players.length : numbered ? telling.filter(Boolean).length : telling.lastIndexOf(true) + 1;
    const labels =
      spots && !(quiet && !behind.some(Boolean))
        ? starting.map((_, i) => add({ is: "spot", id: `spot:${side}:${group.key}:${i}`, side, label: spots[i], second: Boolean(behind[i]), listed }))
        : [];
    const tucks = Object.fromEntries(group.players.flatMap((p) => (sizeFor(p).tuck ? [[id(p), sizeFor(p).tuck!]] : [])));
    const zone: PlayersZone = {
      z: "players",
      id: `${of}:${group.key}`,
      size,
      band: hasBand ? add({ is: "band", id: `band:${side}:${group.key}`, side, group, face: bench ? null : face, columns, template }) : null,
      tag:
        bench && group.players.length
          ? { id: add({ is: "tag", id: `tag:${side}:${group.key}`, side, group }), w: Math.round(words13(block.title ?? group.name) + 16) }
          : null,
      tiles: [...starting, ...deep].map(id),
      lead: new Set(group.players.filter((p) => p.player.starter).map(id)),
      first: numbered ? [...group.players].sort((x, y) => use(y, sport) - use(x, sport)).map(id) : null,
      top: bench ? 0 : spots ? spots.length : Math.min(block.top, most),
      most: bench ? 0 : most,
      across: spots ? spots.length : across,
      down,
      least,
      want: listed ? 30 : want,
      noted: size0.base + size0.extra,
      ...(Object.keys(tucks).length ? { tucks } : {}),
      wide: listed ? 210 : wide,
      gap: listed ? -1 : gap,
      spots: spots
        ? {
            labels,
            behind: starting.map((_, i) => (behind[i] ? id(behind[i]!) : null)),
            wide: spots.map((spot) => (spot.length < 3 ? 26 : spot.length < 4 ? 32 : 38)),
            names: starting.map((_, i) => (behind[i] ? behindWidth(behind[i]!.player) : 0)),
          }
        : null,
      chips: Object.fromEntries(group.players.map((p) => [id(p), chipWidth(p.player, bench || face.shape === "name" ? null : chipStat(p, face, sport))])),
      filler: [],
    };
    // A formation too deep to stand in its own rows: tiles past the spots are never drawn in full.
    if (spots) zone.tiles = starting.map(id);
    const holes = bench ? 0 : holesIn(block, group);
    if (holes) {
      zone.filler = spares[of]
        .splice(0, holes)
        .map((info) =>
          add(
            { is: "info", id: `info:${side}:${group.key}:${info.key}`, title: info.title, parts: [{ team: who[of].team, infos: [info] }], named: false },
            { spare: true },
          ),
        );
    }
    if (!spots || !deep.length) return zone;
    // Third string and past: a strip under the formation.
    const strip: PlayersZone = { ...zone, id: `${zone.id}:deep`, band: null, tiles: deep.map(id), lead: new Set(), top: 0, most: 0, spots: null, across: 3 };
    return { z: "rows", size, gap: 0, of: [zone, strip] };
  };

  const card = (id: string, title: string, parts: InfoPart[], named: boolean): Zone & { z: "block" } => ({
    z: "block",
    id: add({ is: "info", id, title, parts, named }),
    size: Math.max(...parts.map((p) => p.infos.reduce((n, info) => n + weightOf(info), 0))),
    rank: 3,
    drops: true,
    wide: 120,
  });

  const build = (area: Area, wide: number, quiet = false): Zone | null => {
    if ("rows" in area) {
      // The same formation again (a second line under the first) keeps the headings over the first.
      const formation = (part: Area | undefined) =>
        part && "block" in part && part.block.is === "players" && part.block.spots ? `${part.block.of}${part.block.spots}` : null;
      const of = area.rows.flatMap((part, i) => build(part, wide, i > 0 && formation(part) !== null && formation(part) === formation(area.rows[i - 1])) ?? []);
      return of.length ? { z: "rows", size: area.size, gap: 4, of } : null;
    }
    if ("cols" in area) {
      const total = area.cols.reduce((n, part) => n + part.size, 0);
      const of = area.cols.flatMap((part) => build(part, (wide * part.size) / total) ?? []);
      const both = (["a", "b"] as const).every((of) => blocksOf(area).some((b) => "of" in b && b.of === of));
      return of.length ? { z: "cols", size: area.size, gap: both ? 8 : 4, of } : null;
    }
    const { block, size } = area;
    const n = at.get(block)!;
    drawing = n;
    const id = `${block.is}:${n}`;
    switch (block.is) {
      case "team": {
        const { team, unit } = who[block.of];
        const zone: Zone = { z: "block", id: add({ is: "team", id: `team:${team.side}:${n}`, team, shows: block.shows, unit }), size, rank: 0 };
        // Football: whoever is called from the other tab opens under their team's bar, and nobody's board flips (Jed, Dec 23).
        return { z: "rows", size, gap: 4, of: [zone, { z: "opens", side: team.side, size: 1 }] };
      }
      case "stories": {
        const side = block.of === "both" ? null : who[block.of].team.side;
        const told = blocks.some((b) => b.is === "stories" && b.of === "both");
        const stories = rail.filter((story) => (side === null ? true : story.side === side || (!told && boardOf(story) === side)));
        return stories.length
          ? {
              z: "block",
              id: add({ is: "stories", id, title: block.title ?? "Storylines", team: side === null ? null : who[block.of as Team].team, stories }),
              size,
              rank: 1,
              wide: side === null ? 206 : 164,
            }
          : null;
      }
      case "matchup": {
        const rows = compared?.rows ?? [];
        return rows.length
          ? { z: "block", id: add({ is: "matchup", id, title: block.title ?? "Matchup", rows }), size, rank: 3, drops: true, wide: 222 }
          : null;
      }
      case "facts": {
        const found = infos.get(block) ?? [];
        if (!found.length) return null;
        // One team's few words (the coach, the last game, the next one) are a line, as boards print them; the rest get a box.
        const few = block.of === "both" ? [] : found.filter(({ info }) => isFew(info));
        if (few.length && few.length < found.length && block.as !== "chips") {
          const { team } = who[few[0].of];
          const row: Zone = {
            z: "block",
            id: add({ is: "line", id: `${id}:${team.side}:few`, side: team.side, team, infos: few.map((f) => f.info) }),
            size: 1,
            rank: 0,
          };
          const cards = cardsOf(found.filter((f) => !few.includes(f))).map(({ title, parts }, i) =>
            card(
              `${id}:${i}`,
              title,
              parts.map(({ of, infos }) => ({ team: who[of].team, infos })),
              false,
            ),
          );
          return { z: "rows", size, gap: 4, of: few[0] === found[0] ? [row, ...inLines(cards, wide)] : [...inLines(cards, wide), row] };
        }
        if (block.as !== "cards" || few.length) {
          const parts = sides(block).flatMap((of): Zone[] => {
            const mine = found.filter((f) => f.of === of).map((f) => f.info);
            const { team } = who[of];
            const pairs = mine.flatMap((info) => info.pairs);
            if (block.as === "chips" && pairs.length > 2) {
              const others = mine.filter((info) => !info.pairs.length);
              return [
                {
                  z: "block",
                  id: add(
                    { is: "chips", id: `${id}:${team.side}`, side: team.side, team, pairs },
                    { kinds: mine.flatMap((info) => (info.pairs.length ? [info.kind] : [])) },
                  ),
                  size: 1,
                  rank: 0,
                },
                ...others.map((info): Zone => card(`${id}:${team.side}:${info.key}`, info.title, [{ team, infos: [info] }], false)),
              ];
            }
            return mine.length ? [{ z: "block", id: add({ is: "line", id: `${id}:${team.side}`, side: team.side, team, infos: mine }), size: 1, rank: 0 }] : [];
          });
          return { z: "rows", size, gap: 4, of: parts };
        }
        const cards = cardsOf(found).map(({ title, parts }, i): Zone & { z: "block" } => {
          const rows = compare(parts, who);
          return rows
            ? {
                z: "block",
                id: add({ is: "matchup", id: `${id}:${i}:both`, title, rows }, { kinds: parts.flatMap((p) => p.infos.map((info) => info.kind)) }),
                size: 1.4,
                rank: 3,
                drops: true,
                wide: 150,
              }
            : card(
                `${id}:${i}`,
                title,
                parts.map(({ of, infos }) => ({ team: who[of].team, infos })),
                block.of === "both",
              );
        });
        return { z: "rows", size, gap: 4, of: inLines(cards, wide) };
      }
      case "players":
      case "bench": {
        const mine = groups[block.of];
        const own = blocks.filter((b) => b.is === "players" && b.of === block.of);
        const group =
          block.is === "bench" ? (blocks.find((b) => b.is === "bench" && b.of === block.of) === block ? mine.at(-1) : undefined) : mine[own.indexOf(block)];
        return group?.players.length ? players(block, block.of, group, size, wide, quiet) : null;
      }
      case "field": {
        const { team } = who[block.of];
        const nine = groups[block.of].flatMap((g) => g.players);
        const spots = FIELD.flatMap((spot) => {
          const found = nine.find((p) => p.player.starter && fieldSpot(p.player.position) === spot);
          return found && spot !== "P" ? [{ spot, player: found.player }] : [];
        });
        const pitcher =
          nine.find((p) => p.player.starter && fieldSpot(p.player.position) === "P")?.player ?? nine.find((p) => p.kind === "pitch")?.player ?? null;
        return spots.length < 3 && !pitcher
          ? null
          : { z: "block", id: add({ is: "field", id: `${id}:${team.side}`, side: team.side, spots, pitcher }), size, rank: 1, stretch: true, wide: 230 };
      }
      case "list": {
        const { team } = who[block.of];
        const list = groups[block.of].flatMap((g) => g.players.map((p) => p.player)).sort(byNumber);
        const across = Math.ceil(list.length / 36);
        return list.length
          ? {
              z: "block",
              id: add({
                is: "list",
                id: `${id}:${team.side}`,
                side: team.side,
                title: block.title ?? (team.school || team.mascot || "Roster"),
                players: list,
                across,
              }),
              size: 0.01,
              rank: 0,
              stretch: true,
              wide: 104 * across,
            }
          : null;
      }
    }
  };

  const zone = build(layout.page, width) ?? { z: "rows", size: 1, gap: 0, of: [] };
  drawing = undefined;
  // Football's other unit: drawn, out of sight, so a called name still opens at once.
  for (const key of ["a", "b"] as const) {
    const { team, unit } = who[key];
    if (!unit) continue;
    const drawn = new Set(groups[key].flatMap((g) => g.players.map((p) => p.player.id)));
    for (const placed of startingSections(stillOn(team.players, orders?.[team.side]), sport).flatMap((s) => s.players)) {
      const { player } = placed;
      if (drawn.has(player.id)) continue;
      drawn.add(player.id);
      add({
        is: "tile",
        id: `${team.side}:${player.id}`,
        side: team.side,
        placed: { ...placed, id: player.id },
        group: null,
        face: faceFor(key),
        lead: false,
        turn: null,
        size: sizeOf(faceFor(key), look, 4, 1),
        columns: null,
        template: null,
        dress: UNDRESSED,
        stacked: false,
      });
    }
  }
  return { zone, items };
}

/** The empty places at the end of a grid of boxes. */
function holesIn(block: Extract<Block, { is: "players" }>, group: Group): number {
  const across = Math.min(block.across, Math.max(1, group.players.length));
  if (block.spots || across < 2 || block.face.shape !== "box") return 0;
  const telling = group.players.map((p) => says(p.player));
  const most = !telling.includes(true) ? group.players.length : block.order === "number" ? telling.filter(Boolean).length : telling.lastIndexOf(true) + 1;
  return (across - (Math.min(block.top, most) % across)) % across;
}

const UNDRESSED: Dress = { say: "name", labels: null, cells: null, who: 30, lines: 1, line: null, strip: false };
const PLAIN: Face = { shape: "box", stats: [], form: "strip", at: "under", second: null, bio: [], bar: false, slim: false, notes: 2, last: false, blanks: [] };

/** The spots' second string: whoever is next there, never a guard over a tackle's spot. */
function secondString(rest: readonly Placed[], spots: readonly string[]): (Placed | null)[] {
  const left = [...rest];
  const out: (Placed | null)[] = spots.map(() => null);
  // The slot's backup comes after the outside receivers', as its starter does (who.ts).
  const inTurn = spots.map((_, i) => i).sort((a, b) => Number(spots[a] === "SLOT") - Number(spots[b] === "SLOT"));
  for (const at of inTurn) {
    const i = left.findIndex((p) => spotFits(p.player.position, spots[at]));
    if (i >= 0) out[at] = left.splice(i, 1)[0];
  }
  return out;
}

const fieldSpot = (position: string) => {
  const first = position.toUpperCase().split(/[^A-Z0-9]+/)[0] ?? "";
  return { RHP: "P", LHP: "P", SP: "P", RP: "P", PITCHER: "P", CATCHER: "C", SHORTSTOP: "SS" }[first] ?? first;
};

/** Both teams' numbers of one kind, side by side under one set of labels, when they mostly have the same ones. */
export function compare(parts: readonly { of: Team; infos: Info[] }[], who: Record<Team, { team: LiveTeam }>): MatchupRow[] | null {
  if (parts.length !== 2 || parts.some(({ infos }) => infos.some((info) => !info.pairs.length || info.lines.length || info.table))) return null;
  const pairs = (side: Side) => parts.filter((p) => who[p.of].team.side === side).flatMap((p) => p.infos.flatMap((info) => info.pairs));
  const [away, home] = [pairs("away"), pairs("home")];
  // A list that repeats a label (two games against one opponent) isn't one number a label: side by side, the second would read as the first.
  if ([away, home].some((list) => new Set(list.map(([label]) => label.toLowerCase())).size < list.length)) return null;
  const value = (list: [string, string][], label: string) => list.find(([l]) => l.toLowerCase() === label.toLowerCase())?.[1] ?? "";
  const labels = away.map(([label]) => label);
  const more = home.map(([label]) => label).filter((label) => !value(away, label));
  if (labels.length - more.length < labels.length / 2 || labels.filter((label) => value(home, label)).length < 2) return null;
  return [...labels, ...more].map((label) => ({ label, away: value(away, label), home: value(home, label) }));
}

const letters = (info: Info) =>
  info.lines.reduce((n, line) => n + noteWords(line).length + 10, 0) +
  info.pairs.reduce((n, [a, b]) => n + a.length + b.length + 8, 0) +
  (info.table?.rows.length ?? 0) * 36;
const SMALL: Partial<Record<Info["kind"], string>> = { coach: "coach", last: "last game", starters: "starters" };
const isFew = (info: Info) =>
  Boolean(SMALL[info.kind]) && !info.table && !info.pairs.length && info.lines.length === 1 && noteWords(info.lines.join(" ")).length <= 90;
/**
 * Team info as the boxes it's drawn in. Both teams' coaches are one box, and so
 * are the lines that are only a few words each: "Coach, last game, next game".
 */
function cardsOf(found: readonly { of: Team; info: Info }[]): { title: string; parts: { of: Team; infos: Info[] }[] }[] {
  type Box = { kind: Info["kind"]; title: string; nth: number; parts: { of: Team; infos: Info[] }[] };
  const boxes: Box[] = [];
  const count = new Map<string, number>();
  for (const { of, info } of found) {
    const key = `${of}${info.kind}`;
    const nth = count.get(key) ?? 0;
    count.set(key, nth + 1);
    const box = boxes.find((b) => b.kind === info.kind && b.nth === nth && !b.parts.some((p) => p.of === of));
    if (box) {
      box.parts.push({ of, infos: [info] });
      if (box.title !== info.title) box.title = info.kind === "coach" ? "Coaches" : box.title;
    } else boxes.push({ kind: info.kind, title: info.title, nth, parts: [{ of, infos: [info] }] });
  }
  const isSmall = (box: Box) =>
    Boolean(SMALL[box.kind]) &&
    box.parts.every(({ infos: [info] }) => !info.table && !info.pairs.length && info.lines.length === 1 && noteWords(info.lines[0]).length <= 72);
  const small = boxes.filter(isSmall);
  if (small.length < 2) return boxes;
  const teams = [...new Set(small.flatMap((box) => box.parts.map((p) => p.of)))];
  const names = [...new Set(small.map((box) => SMALL[box.kind]!))];
  const title = names.join(", ");
  const one = {
    title: title[0].toUpperCase() + title.slice(1),
    parts: teams.map((of) => ({ of, infos: small.flatMap((box) => box.parts.filter((p) => p.of === of).flatMap((p) => p.infos)) })),
  };
  return boxes.flatMap((box) => (box === small[0] ? [one] : small.includes(box) ? [] : [box]));
}

/** Side by side when there's the width for it, a few to a line. */
function inLines(cards: (Zone & { z: "block" })[], wide: number): Zone[] {
  const fits = Math.max(1, Math.floor(wide / 230));
  if (fits === 1 || cards.length === 1) return cards;
  const lines = Array.from({ length: Math.ceil(cards.length / fits) }, (_, i) => cards.slice(i * fits, (i + 1) * fits));
  return lines.map((of): Zone => ({ z: "cols", size: 1, gap: 4, of }));
}

/** A card's share of a line of them: by how much it says. */
const weightOf = (info: Info) => Math.min(3, Math.max(1, letters(info) / 110));

/** About how tall each item is, before anything can be measured: the first drawing on the server, and the tests. */
export function guessTall(items: readonly Item[]): (id: string, width: number) => Tall {
  const byId = new Map(items.map((item) => [item.id, item]));
  const lines = (count: number, width: number) => Math.max(1, Math.ceil((count * 6.9) / Math.max(40, width - 16)));
  return (id, width) => {
    const item = byId.get(id);
    const flat = (full: number, least = full): Tall => ({ full, least: Math.min(full, least) });
    switch (item?.is) {
      case "team":
        return flat(34);
      case "stories": {
        const across = storyColumns(width, item.stories.length);
        const tall = (story: RailStory, support: boolean) =>
          (support ? 11 : 7) + 18 * lines(story.headline.length + (support ? (story.support?.length ?? 0) + 1 : 0), width / across - 14);
        const sum = (support: boolean) => BAND_H + item.stories.reduce((n, s) => n + tall(s, support), 0) / across + 8;
        return flat(sum(true), sum(false));
      }
      case "matchup":
        return flat(BAND_H + 34 + item.rows.length * 21, BAND_H + 34 + 3 * 21);
      case "info":
        return flat(
          BAND_H +
            8 +
            item.parts
              .flatMap((part) => part.infos)
              .reduce(
                (n, info) =>
                  n + info.lines.reduce((m, l) => m + 17 * lines(noteWords(l).length, width), 0) + (info.pairs.length + (info.table?.rows.length ?? 0)) * 18,
                0,
              ),
          BAND_H + 24,
        );
      case "line":
        return flat(
          10 +
            18 *
              lines(
                item.infos.reduce((n, i) => n + letters(i) + i.title.length, 0),
                width,
              ),
        );
      case "chips":
        return flat(42);
      case "field":
        return flat(186, 150);
      case "list":
        return flat(300, 120);
      default:
        return flat(width > 520 ? 200 : 260);
    }
  };
}
