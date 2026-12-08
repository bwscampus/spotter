// =============================================================================
// How an uploaded sheet is drawn (Jed, Dec 7: "it should keep fonts and colors
// and spacing and style, storylines on the bottom"): part of a board template
// (lib/live/template.ts). Its colors stay the teams' own.
// =============================================================================

/** The typefaces a sheet can be drawn in (components/live/layouts/sheetFonts.ts). "plain" is StatCast's own. */
export const SHEET_FONT_KEYS = [
  "plain",
  "arial",
  "verdana",
  "georgia",
  "times",
  "courier",
  "impact",
  "comic-sans",
  "archivo-black",
  "oswald",
  "bebas-neue",
  "roboto",
  "roboto-condensed",
  "open-sans",
  "lato",
  "montserrat",
  "comfortaa",
  "merriweather",
] as const;
export type SheetFont = (typeof SHEET_FONT_KEYS)[number];

export const SHEET_CELLS = ["number", "name", "position", "grade", "height", "weight", "notes", "stats"] as const;
export type SheetCellKind = (typeof SHEET_CELLS)[number];
/** One cell of a player's row, left to right; `width` is its share of the row. */
export type SheetCell = { kind: SheetCellKind; width: number };

export type Sheet = {
  /** One full-width row per player; otherwise a box per player. */
  rows: boolean;
  /** A row's cells, in the sheet's order. */
  cells: SheetCell[];
  /** The columns the sheet leaves blank to mark by hand: season stats on screen, blank on paper (Jed, Dec 7). */
  blanks: string[];
  /** Where the sheet has its storylines or team facts. Only "bottom" moves them out of the side column. */
  stories: "bottom" | "side" | "none";
  /** The big name is spelled the way it sounds. */
  sounds: boolean;
  /** The number sits in a filled, colored cell. */
  fill: boolean;
  fonts: { title: SheetFont; number: SheetFont; name: SheetFont; notes: SheetFont; stories: SheetFont };
};

const LABEL = /^[A-Za-z0-9%/+#. -]{1,12}$/;
const FONT_PARTS = ["title", "number", "name", "notes", "stories"] as const;
const MAX_BLANKS = 4;

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);

/** A clean sheet, or null when it isn't one. Anything unknown is dropped or made plain; a row always has the number and the name. */
export function cleanSheet(raw: unknown): Sheet | null {
  if (!isObject(raw)) return null;
  const kinds = new Set<SheetCellKind>();
  const cells: SheetCell[] = [];
  for (const cell of Array.isArray(raw.cells) ? raw.cells.slice(0, 16) : []) {
    if (!isObject(cell) || typeof cell.width !== "number" || !Number.isFinite(cell.width)) continue;
    const kind = SHEET_CELLS.find((k) => k === cell.kind);
    if (!kind || kinds.has(kind)) continue;
    kinds.add(kind);
    cells.push({ kind, width: Math.round(Math.min(60, Math.max(4, cell.width))) });
  }
  if (!kinds.has("name")) cells.unshift({ kind: "name", width: 30 });
  if (!kinds.has("number")) cells.unshift({ kind: "number", width: 8 });
  const blanks = (Array.isArray(raw.blanks) ? raw.blanks : [])
    .filter((b): b is string => typeof b === "string")
    .map((b) => b.trim())
    .filter((b, i, all) => LABEL.test(b) && all.indexOf(b) === i)
    .slice(0, MAX_BLANKS);
  const given = isObject(raw.fonts) ? raw.fonts : {};
  const fonts = Object.fromEntries(FONT_PARTS.map((part) => [part, SHEET_FONT_KEYS.find((k) => k === given[part]) ?? "plain"])) as Sheet["fonts"];
  return {
    rows: raw.rows === true,
    cells,
    blanks,
    stories: raw.stories === "bottom" || raw.stories === "side" ? raw.stories : "none",
    sounds: raw.sounds === true,
    fill: raw.fill === true,
    fonts,
  };
}

/**
 * A row's cells for a roster this long. Past ROWS_PER_COLUMN players a team's
 * rows run in two or more columns (a football roster), which have room for
 * only the number, the name and, in two columns, the position.
 */
export const ROWS_PER_COLUMN = 18;
export function rowsFor(sheet: Sheet, players: number): { columns: number; cells: SheetCell[] } {
  const columns = Math.max(1, Math.ceil(players / ROWS_PER_COLUMN));
  // The blank columns sit where the season stats go, whether or not the sheet listed a stats cell.
  const cells: SheetCell[] =
    sheet.blanks.length && !sheet.cells.some((c) => c.kind === "stats") ? [...sheet.cells, { kind: "stats", width: 8 * sheet.blanks.length }] : sheet.cells;
  if (columns === 1) return { columns, cells };
  const keep: SheetCellKind[] = columns === 2 ? ["number", "name", "position"] : ["number", "name"];
  return { columns, cells: cells.filter((c) => keep.includes(c.kind)) };
}

/**
 * The name as the sheet prints it: first on top, last big. A saved respelling
 * ("koh-VAHL-chik") is written as a name ("Koh-Vahl-Chik"); two or more words
 * are the first name then the last, one word is the last name, unless it starts like the first.
 */
export function sheetName(
  player: { first: string; last: string; respelling: string | null },
  sounds: boolean,
): { first: string; last: string; respelled: boolean } {
  const said = sounds ? (player.respelling?.trim() ?? "") : "";
  if (!said) return { first: player.first, last: player.last, respelled: false };
  const title = said.replace(/[\p{L}]+/gu, (w) => w[0].toUpperCase() + w.slice(1).toLowerCase());
  const [head, ...rest] = title.split(/\s+/);
  // A two-word last name with a one-name respelling per word ("VAN DYKE") is still the last name.
  // One word that starts like the first name and not the last ("rah-SHAHD" for Rashad Bellamy) is how the first is said.
  const starts = (name: string) => title[0] === name.trim()[0]?.toUpperCase();
  if (rest.length === 0 && starts(player.first) && !starts(player.last)) return { first: title, last: player.last, respelled: true };
  const lastWords = player.last.trim().split(/\s+/).length;
  if (rest.length === 0 || (lastWords > 1 && rest.length + 1 === lastWords)) return { first: player.first, last: title, respelled: true };
  return { first: head, last: rest.join(" "), respelled: true };
}

/** How many lines a list of storylines takes in a half-screen box, at most `max`. */
export function storyLines(headlines: readonly string[], max = 5, perLine = 58): number {
  return Math.min(
    max,
    headlines.reduce((n, h) => n + Math.max(1, Math.ceil(h.length / perLine)), 0),
  );
}
