import type { LogRow } from "@/lib/matching/matchLog";
import type { Counted } from "./summary";

// =============================================================================
// The game log as spreadsheets (SPEC, Post-Game Screen; Jed, Dec 6: "CSV").
// Two files: the players, with the counts End game saved (from the server),
// and what the mic heard, line by line, built in the browser from its own log
// (the log never leaves the laptop: TECH_RULES 3). A cell that starts with
// = + - @ (or a tab or return) gets a leading ' so a spreadsheet shows it as
// text and never runs it as a formula (OWASP, CSV injection).
// =============================================================================

/** A cell as the file writes it: escaped against formulas, quoted when it holds a comma, quote or line break. */
export function csvCell(value: unknown): string {
  if (value === null || value === undefined) return "";
  let text = String(value);
  if (typeof value === "string" && /^[=+\-@\t\r]/.test(text)) text = `'${text}`;
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

/** The byte-order mark, written out so it can be seen. */
const BOM = String.fromCharCode(0xfeff);

/** A whole file: a byte-order mark so Excel reads accented names right, a header row, then the rows. */
export function toCsv(header: readonly string[], rows: readonly (readonly unknown[])[]): string {
  return `${BOM}${[header.map(csvCell).join(","), ...rows.map((row) => row.map(csvCell).join(","))].join("\r\n")}\r\n`;
}

export const PLAYERS_HEADER = ["team", "number", "first_name", "last_name", "times_said", "opened_by_voice", "opened_by_tap"] as const;

/** One row per player with counts, in the recap's team order. */
export function playersCsv(rows: readonly Counted[]): string {
  return toCsv(
    PLAYERS_HEADER,
    rows.map(({ player, said, opened, tapped }) => [player.team, player.jersey, player.first, player.last, said, opened, tapped]),
  );
}

/** The heard file's columns: the browser log's own (lib/matching/matchLog.ts), escaped here. */
const HEARD_COLUMNS: readonly (readonly [string, keyof LogRow])[] = [
  ["timestamp", "at"],
  ["type", "type"],
  ["name", "name"],
  ["word", "word"],
  ["match_score", "score"],
  ["threshold", "threshold"],
  ["deepgram_confidence", "confidence"],
  ["result", "source"],
  ["cue", "cue"],
  ["cue_word", "cueWord"],
  ["reason", "reason"],
  ["ms_to_paint", "latencyMs"],
  ["ms_to_dom", "domMs"],
];

/** What the mic heard in one game, line by line. */
export function heardCsv(rows: readonly LogRow[]): string {
  return toCsv(
    HEARD_COLUMNS.map(([header]) => header),
    rows.map((row) => HEARD_COLUMNS.map(([, key]) => row[key])),
  );
}

/** "statcast-2026-12-11-players.csv": the game's date, or none. */
export function csvFileName(gameDate: string | null, which: "players" | "heard"): string {
  const day = gameDate && /^\d{4}-\d{2}-\d{2}$/.test(gameDate) ? `-${gameDate}` : "";
  return `statcast${day}-${which === "players" ? "players" : "what-the-mic-heard"}.csv`;
}
