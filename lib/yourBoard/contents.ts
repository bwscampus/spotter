// =============================================================================
// What an uploaded board says beyond a roster (Jed, Dec 26: "If any information
// isn't getting put on the computer, it is worse automatically"): each player's
// tag, notes and other stat lines, and the team's own boxes (coach, team stats,
// score by quarter, the next game). Read by lib/upload, saved with the team
// (0062), and drawn by components/live/yours.
//
// A note keeps the words its writer highlighted, in the color they used:
// "[[yellow:Last game]] 22 for 131 and a TD". It's plain text with marks, never
// HTML: noteParts() splits it and React draws the pieces.
// =============================================================================

/** Highlighters, solid labels (white on dark), colored ink, and bold. */
export const MARKS = [
  "yellow",
  "green",
  "blue",
  "pink",
  "orange",
  "purple",
  "red",
  "gray",
  "black",
  "navy",
  "maroon",
  "forest",
  "royal",
  "bold",
  "ink-red",
  "ink-blue",
  "ink-green",
  "ink-orange",
  "ink-purple",
] as const;
export type Mark = (typeof MARKS)[number];
export type NotePart = { text: string; mark: Mark | null };

const isMark = (value: string): value is Mark => (MARKS as readonly string[]).includes(value);
const MARKED = /\[\[([a-z-]{2,12}):((?:(?!\]\]).)*)\]\]/g;

/** A note as its pieces, in order. Unknown marks are plain words. */
export function noteParts(note: string): NotePart[] {
  const parts: NotePart[] = [];
  const add = (text: string, mark: Mark | null) => {
    if (text) parts.push({ text, mark });
  };
  let at = 0;
  for (const found of note.matchAll(MARKED)) {
    add(note.slice(at, found.index), null);
    add(found[2], isMark(found[1]) ? found[1] : null);
    at = found.index + found[0].length;
  }
  add(note.slice(at), null);
  return parts;
}

/** The words alone. */
export const noteWords = (note: string): string =>
  noteParts(note)
    .map((part) => part.text)
    .join("")
    .replace(/\s+/g, " ")
    .trim();

/** "Red zone: 8 of his 9 TD" with its first words marked the way its board marks them, unless its writer already marked some. */
export function leadNote(note: string, mark: Mark | null): string {
  if (note.includes("[[")) return note;
  const lead = /^([^:.]{2,30}):\s+(?=\S)/.exec(note);
  return lead ? `[[${mark ?? "bold"}:${lead[1]}]] ${note.slice(lead[0].length)}` : note;
}

/** One line of text with its marks closed and known, cut at a word when it's over `max` letters; "" when there are no words. */
export function cleanNote(raw: unknown, max: number): string {
  if (typeof raw !== "string") return "";
  // eslint-disable-next-line no-control-regex -- control characters have no place in a note
  const line = raw
    .replace(/[\u0000-\u001f\u007f]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  let left = max;
  let out = "";
  for (const { text, mark } of noteParts(line)) {
    // A stray half of a mark would show as brackets on the board.
    let words = text.replace(/\[\[[a-z-]{2,12}:|\[\[|\]\]/g, "");
    if (words.length > left) words = words.slice(0, left).replace(/\s+\S*$/, "");
    left -= words.length;
    if (!words.trim()) out += words;
    else if (mark) {
      const [, before, inside, after] = words.match(/^(\s*)([\s\S]*?)(\s*)$/)!;
      out += `${before}[[${mark}:${inside}]]${after}`;
    } else out += words;
    if (left <= 0) break;
  }
  return out.trim();
}

// -----------------------------------------------------------------------------
// A player's own
// -----------------------------------------------------------------------------

/** A stat line that isn't this season's: "Last year", "Career", "Career highs", "vs LHP", as the board worded it. */
export type ExtraLine = { label: string; text: string };
export type PlayerExtra = {
  /** Two to eight words under the number or name: "4 straight 100-yard games". */
  tag: string | null;
  notes: string[];
  lines: ExtraLine[];
  /** The school or team they came from. */
  from: string | null;
};

export const MAX_NOTES = 20;
export const MAX_NOTE = 320;
export const MAX_TAG = 60;
export const MAX_LINES = 12;
export const MAX_LINE = 240;
/** What the column holds (0062), well over what the limits above make of a real board. */
export const MAX_EXTRA_BYTES = 12_000;

const asRecord = (value: unknown): Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value) ? (value as Record<string, unknown>) : {};
const list = (value: unknown): unknown[] => (Array.isArray(value) ? value : []);
const words = (value: unknown, max: number): string | null => cleanNote(value, max).replace(/\[\[[a-z-]+:|\]\]/g, "") || null;
const bytes = (value: unknown) => new TextEncoder().encode(JSON.stringify(value)).length;
const unique = (notes: string[]) => {
  const seen = new Set<string>();
  return notes.filter((note) => {
    const key = noteWords(note).toLowerCase();
    return key !== "" && !seen.has(key) && Boolean(seen.add(key));
  });
};

export const NO_EXTRA: PlayerExtra = { tag: null, notes: [], lines: [], from: null };

/** A player's extras, cleaned; null when there's nothing in them. */
export function cleanExtra(raw: unknown): PlayerExtra | null {
  const r = asRecord(raw);
  const extra: PlayerExtra = {
    tag: cleanNote(r.tag, MAX_TAG) || null,
    notes: unique(
      list(r.notes)
        .map((note) => cleanNote(note, MAX_NOTE))
        .filter(Boolean),
    ).slice(0, MAX_NOTES),
    lines: list(r.lines)
      .map((line) => ({ label: words(asRecord(line).label, 32) ?? "", text: words(asRecord(line).text, MAX_LINE) ?? "" }))
      .filter((line) => line.label && line.text)
      .slice(0, MAX_LINES),
    from: words(r.from, 60),
  };
  while (bytes(extra) > MAX_EXTRA_BYTES && extra.notes.length) extra.notes.pop();
  return extra.tag || extra.notes.length || extra.lines.length || extra.from ? extra : null;
}

// -----------------------------------------------------------------------------
// The team's own
// -----------------------------------------------------------------------------

export const CARD_KINDS = ["coach", "staff", "stats", "quarters", "last", "next", "schedule", "notes", "other"] as const;
export type CardKind = (typeof CARD_KINDS)[number];
/** One headed box on the board that isn't a player: "Head coach", "Team stats", "Score by quarter", "Offensive line". */
export type TeamCard = {
  kind: CardKind;
  title: string;
  /** Football: the page it was on, so it shows with that unit. Null: with either. */
  side: "offense" | "defense" | null;
  lines: string[];
  table: { cols: string[]; rows: string[][] } | null;
};

export const MAX_CARDS = 24;
export const MAX_CARD_LINES = 24;
export const MAX_CARD_ROWS = 40;
export const MAX_CARD_COLS = 8;
export const MAX_CARDS_BYTES = 40_000;

function cleanTable(raw: unknown): TeamCard["table"] {
  const r = asRecord(raw);
  const cell = (value: unknown) => words(typeof value === "number" ? String(value) : value, 40) ?? "";
  const rows = list(r.rows)
    .map((row) => list(row).slice(0, MAX_CARD_COLS).map(cell))
    .filter((row) => row.some(Boolean))
    .slice(0, MAX_CARD_ROWS);
  if (!rows.length) return null;
  const width = Math.max(...rows.map((row) => row.length));
  const cols = list(r.cols).slice(0, width).map(cell);
  const fill = (row: string[]) => [...row, ...Array<string>(width - row.length).fill("")];
  return { cols: cols.some(Boolean) ? fill(cols) : [], rows: rows.map(fill) };
}

/** The team's boxes, cleaned: empty ones dropped, and the last ones when it's all too much to keep. */
export function cleanCards(raw: unknown): TeamCard[] {
  const cards = list(raw).flatMap((item): TeamCard[] => {
    const r = asRecord(item);
    const lines = unique(
      list(r.lines)
        .map((line) => cleanNote(line, MAX_NOTE))
        .filter(Boolean),
    ).slice(0, MAX_CARD_LINES);
    const table = cleanTable(r.table);
    if (!lines.length && !table) return [];
    const kind = CARD_KINDS.includes(r.kind as CardKind) ? (r.kind as CardKind) : "other";
    return [{ kind, title: words(r.title, 48) ?? TITLES[kind], side: r.side === "offense" || r.side === "defense" ? r.side : null, lines, table }];
  });
  const kept = cards.slice(0, MAX_CARDS);
  while (kept.length && bytes(kept) > MAX_CARDS_BYTES) kept.pop();
  return kept;
}

/** What a box is called when its board gave it no heading. */
export const TITLES: Record<CardKind, string> = {
  coach: "Head coach",
  staff: "Coaches",
  stats: "Team stats",
  quarters: "Score by quarter",
  last: "Last game",
  next: "Next game",
  schedule: "Schedule",
  notes: "Team notes",
  other: "Notes",
};
