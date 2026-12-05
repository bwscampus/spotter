import { MAX_HEADLINE_WORDS, MAX_SUPPORT_CHARS, wordsIn } from "./types";

// =============================================================================
// How computed storylines are written: 8 words at most, numbers as an
// announcer says them, and a "From" line built from what's saved (nothing
// records which file a row came from, and file names are never kept).
// =============================================================================

/** The first way of saying it that fits a headline, or null when none does. */
export function fit(...ways: readonly string[]): string | null {
  return ways.find((way) => wordsIn(way) > 0 && wordsIn(way) <= MAX_HEADLINE_WORDS) ?? null;
}

/** A support line, cut at a word to its limit. */
export function support(text: string): string {
  const line = text.replace(/\s+/g, " ").trim();
  if (line.length <= MAX_SUPPORT_CHARS) return line;
  return line.slice(0, MAX_SUPPORT_CHARS + 1).replace(/\s+\S*$/, "").replace(/[,;:]$/, "");
}

/** "1,000", "19.0" for an average. */
export const num = (n: number, decimals = 0) => n.toLocaleString("en-US", { minimumFractionDigits: decimals, maximumFractionDigits: decimals });

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** "Dec 1" from "2026-12-01", or "" for anything else. */
export function day(date: string | null): string {
  const match = date?.match(/^\d{4}-(\d{2})-(\d{2})/);
  if (!match) return "";
  const month = MONTHS[Number(match[1]) - 1];
  return month ? `${month} ${Number(match[2])}` : "";
}

/** "Dec 1" for a moment, in the announcer's time zone when known. */
export function dayOf(at: string | null, timeZone?: string | null): string {
  if (!at) return "";
  const when = new Date(at);
  if (Number.isNaN(when.getTime())) return "";
  try {
    return when.toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: timeZone || "UTC" });
  } catch {
    return when.toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
  }
}

/** "Falcons stats, uploaded Dec 1", or "Falcons stats" when the date isn't known. */
export function source(team: string, what: string, at: string | null, timeZone?: string | null): string {
  const when = dayOf(at, timeZone);
  return when ? `${team} ${what}, uploaded ${when}` : `${team} ${what}`;
}

/** "Falcons'", "Hollins'", "Storm's", "Tuipulotu's". */
export const possessive = (name: string) => (/s$/i.test(name) ? `${name}'` : `${name}'s`);

const WORDS = ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten"];
/** "three" up to ten, then digits: as it's said. */
export const countWord = (n: number) => WORDS[n] ?? String(n);

/** Letters only, lowercase: for matching names and opponents as printed. */
export const plain = (text: string) =>
  text
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9 ]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();

/** A short, stable hash of a text, for keys. */
export function hash(text: string): string {
  let h = 5381;
  for (let i = 0; i < text.length; i++) h = ((h << 5) + h + text.charCodeAt(i)) >>> 0;
  return h.toString(36);
}
