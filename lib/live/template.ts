import type { LivePlayer, LiveStat } from "./board";
import { cleanSheet, type Sheet } from "./sheet";
import { cleanLayout, type BoardLayout } from "@/lib/yourBoard/layout";
import { TEMPLATE_SPORTS } from "./sports";

// =============================================================================
// Your own board (SPEC, Upload your own template; Jed, Dec 7: several,
// each with a name; Dec 6: "StatCast should use team colors no matter what"). The upload reads an
// old board (a photo or PDF) into this small description: which stats each
// player shows, how the players sit on the page, whether each had a notes
// box, and the look. Colors are never part of it: they always come from the
// teams. components/live/layouts/TemplateBoard.tsx draws it.
//
// A saved board can also be a BoardLayout (Jed, Dec 26: lib/yourBoard/,
// components/live/yours/): every board uploaded since Dec 28, 2026
// (lib/upload/boardRead.ts). BoardTemplate stays for the ones saved before.
// =============================================================================

export const TEMPLATE_STATS_MAX = 8;

export type BoardTemplate = {
  /** The sport the old board was for: the template is that sport's "Yours" board. */
  sport: string;
  /** The stat labels each player shows, in the old board's order ("PPG", "RPG", ...). */
  stats: string[];
  /** Players across, per team. */
  columns: 2 | 3 | 4 | 5 | 6;
  /** By jersey number, by position, or in the roster's own order. */
  order: "number" | "position" | "roster";
  /** Football: offense, defense and special teams apart. */
  units: boolean;
  /** A box for notes under each player: none, a line or two, or a big one. */
  notes: "none" | "small" | "large";
  /** Thin or heavy lines between players. */
  lines: "thin" | "heavy";
  /** Square or round corners on each player's box. */
  corners: "square" | "round";
  /** The names' type: plain, bold, or condensed. */
  type: "plain" | "bold" | "condensed";
  /** Roomy or tight spacing. */
  density: "roomy" | "tight";
  /** The sheet's own rows, typefaces and storylines box (Jed, Dec 7). Boards saved before it have none. */
  sheet?: Sheet;
};

/** Labels the same stat goes by on different boards. */
const ALIASES: Record<string, string[]> = {
  PPG: ["PTS", "POINTS"],
  RPG: ["REB", "REBOUNDS"],
  APG: ["AST", "ASSISTS"],
  SPG: ["STL", "STEALS"],
  BPG: ["BLK", "BLOCKS"],
  "FG%": ["FG PCT", "FGP"],
  "3P%": ["3PT%", "3FG%"],
  "FT%": ["FT PCT", "FTP"],
};

/** Whether two labels mean the same stat (PPG and PTS). */
export function sameStat(a: string, b: string): boolean {
  const x = a.trim().toUpperCase();
  const y = b.trim().toUpperCase();
  if (x === y) return true;
  return Object.entries(ALIASES).some(([key, others]) => [key, ...others].includes(x) && [key, ...others].includes(y));
}

/** The player's numbers for the template's stats, in its order; a stat the player has no number for shows "–". */
export function templateStats(player: Pick<LivePlayer, "lead" | "more">, labels: readonly string[]): LiveStat[] {
  const all = [...player.lead, ...player.more];
  return labels.slice(0, TEMPLATE_STATS_MAX).map((label) => {
    const found = all.find((s) => sameStat(s.label, label));
    return { label, value: found?.value ?? "–", scoring: found?.scoring };
  });
}

// -----------------------------------------------------------------------------
// Reading a template back (the AI's answer, the saved row, the save action):
// anything that isn't one of the choices above is refused, labels are trimmed.
// -----------------------------------------------------------------------------

export { TEMPLATE_SPORTS };

type ColumnChoice = 2 | 3 | 4 | 5 | 6;
const ONE_OF = {
  order: ["number", "position", "roster"],
  notes: ["none", "small", "large"],
  lines: ["thin", "heavy"],
  corners: ["square", "round"],
  type: ["plain", "bold", "condensed"],
  density: ["roomy", "tight"],
} as const;

/** A stat label as a board prints it: short, letters, digits and a few marks. */
const STAT_LABEL = /^[A-Za-z0-9%/+#. -]{1,12}$/;

function pick<T extends string>(value: unknown, choices: readonly T[]): T | null {
  return typeof value === "string" && (choices as readonly string[]).includes(value) ? (value as T) : null;
}

/** A clean template, or null when it isn't one. Columns outside 2 to 6 are brought inside. */
export function cleanTemplate(raw: unknown): BoardTemplate | null {
  if (typeof raw !== "object" || raw === null || Array.isArray(raw)) return null;
  const r = raw as Record<string, unknown>;
  const sport = pick(r.sport, TEMPLATE_SPORTS);
  const order = pick(r.order, ONE_OF.order);
  const notes = pick(r.notes, ONE_OF.notes);
  const lines = pick(r.lines, ONE_OF.lines);
  const corners = pick(r.corners, ONE_OF.corners);
  const type = pick(r.type, ONE_OF.type);
  const density = pick(r.density, ONE_OF.density);
  if (!sport || !order || !notes || !lines || !corners || !type || !density) return null;
  if (typeof r.columns !== "number" || !Number.isFinite(r.columns)) return null;
  const columns = Math.min(6, Math.max(2, Math.round(r.columns))) as ColumnChoice;
  const seen = new Set<string>();
  const stats = (Array.isArray(r.stats) ? r.stats : [])
    .filter((s): s is string => typeof s === "string")
    .map((s) => s.trim())
    .filter((s) => STAT_LABEL.test(s) && !seen.has(s.toUpperCase()) && seen.add(s.toUpperCase()))
    .slice(0, TEMPLATE_STATS_MAX);
  const sheet = cleanSheet(r.sheet);
  return { sport, stats, columns, order, units: sport === "football" && r.units === true, notes, lines, corners, type, density, ...(sheet ? { sheet } : {}) };
}

/** Whether this board draws its own storylines, so the side column isn't drawn (Jed, Dec 7). */
export const storiesBelow = (t: SavedBoard["template"] | null) => (isBoardLayout(t) ? true : t?.sheet?.stories === "bottom");

/** An uploaded board in its own layout (Jed, Dec 26), not one saved before it. */
export const isBoardLayout = (t: SavedBoard["template"] | null | undefined): t is BoardLayout => Boolean(t && "v" in t);

/** A saved board of either kind, or null when it's neither. */
export const cleanSavedBoard = (raw: unknown): SavedBoard["template"] | null => cleanLayout(raw) ?? cleanTemplate(raw);

/** What the board copied, in plain words (the upload page's "What it copied"). */
export function templateSummary(t: BoardTemplate): string[] {
  const order = t.order === "number" ? "in number order" : t.order === "position" ? "by position" : "in roster order";
  const { sheet } = t;
  const blanks = sheet?.blanks.length ? [`${sheet.blanks.join(", ")}: season stats on screen, blank when you print`] : [];
  return [
    ...(t.stats.length ? [`Stats: ${t.stats.join(", ")}`] : blanks.length ? [] : ["No stats on each player"]),
    ...blanks,
    sheet?.rows ? `A row for each player, ${order}` : `${t.columns} players across, ${order}${t.units ? ", offense and defense apart" : ""}`,
    ...(sheet?.sounds ? ["Names spelled the way they sound"] : []),
    ...(sheet?.rows
      ? []
      : [t.notes === "none" ? "No notes boxes" : t.notes === "large" ? "A big notes box for each player" : "A small notes box for each player"]),
    ...(sheet?.stories === "bottom" ? ["Storylines along the bottom"] : []),
    sheet?.rows
      ? `${t.lines === "heavy" ? "Heavy" : "Thin"} lines and your sheet's fonts`
      : `${t.lines === "heavy" ? "Heavy" : "Thin"} lines, ${t.corners} corners, ${t.type} names, ${t.density} spacing`,
    "Colors: each team's own",
  ];
}

// -----------------------------------------------------------------------------
// Your boards (0057; Jed, Dec 7): several, each with a name.
// -----------------------------------------------------------------------------

export type SavedBoard = { id: string; name: string; template: BoardTemplate | BoardLayout };

/** The most boards one account keeps: every one is loaded with a game. */
export const MAX_BOARDS = 30;
export const BOARD_NAME_MAX = 60;

/** A board's name, trimmed, or null when there isn't one. */
export function cleanBoardName(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const name = raw.replace(/\s+/g, " ").trim();
  return name && [...name].length <= BOARD_NAME_MAX ? name : null;
}

/** Saved rows as boards; one that no longer reads as a board is left out. */
export function cleanBoards(raw: unknown): SavedBoard[] {
  if (!Array.isArray(raw)) return [];
  return raw.flatMap((row: { id?: unknown; name?: unknown; spec?: unknown } | null) => {
    const template = cleanSavedBoard(row?.spec);
    return template && typeof row?.id === "string" && typeof row.name === "string" ? [{ id: row.id, name: row.name, template }] : [];
  });
}
