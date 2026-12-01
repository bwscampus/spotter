import { fold } from "@/lib/stats/matchStats";
import type { Level } from "@/lib/rosters/types";

// =============================================================================
// Is this stats sheet for the team being uploaded? (design: T-Upload, Review.)
// Two questions, from the name the sheet's header prints (SHEET_TEAM_PROPERTY)
// and how many of its rows found a player on the roster:
//
//   another team  "HP_stats.xlsx looks like Mesa Verde, not Harbor Prep."
//                 Nothing from the sheet is used until the announcer says so.
//   another level "HP_stats.xlsx says "Harbor Prep JV"." on a varsity roster.
//                 Used, but listed as a thing to check.
// =============================================================================

/** TUNING: below this share of rows matched, a sheet that names another school is another team's. */
export const OTHER_TEAM_MATCH_SHARE = 0.5;
/** TUNING: with no name on the sheet, a sheet this size with this few matches is still another team's. */
export const UNNAMED_MIN_ROWS = 5;
export const UNNAMED_MATCH_SHARE = 0.2;

export type SheetCheck =
  | { kind: "ok" }
  | { kind: "other"; sheetTeam: string | null; unmatched: number; total: number }
  | { kind: "level"; sheetTeam: string; sheetLevel: SheetLevel };

export type SheetLevel = Level | "sophomore";

/** Words that say nothing about which school: the sport, the level, "High School". */
const GENERIC = new Set([
  "high", "school", "hs", "the", "of", "boys", "girls", "mens", "womens", "varsity", "jv", "junior", "freshman", "frosh",
  "sophomore", "football", "basketball", "hockey", "ice", "volleyball", "baseball", "team", "stats", "statistics", "season",
]);

/** The level a sheet's name says, if it says one. */
export function levelIn(name: string): SheetLevel | null {
  const text = name.toLowerCase();
  if (/\bj\.?v\.?\b|junior varsity/.test(text)) return "jv";
  if (/\bfresh|\bfrosh\b|\b9th\b/.test(text)) return "freshman";
  if (/\bsoph/.test(text)) return "sophomore";
  if (/\bvarsity\b/.test(text)) return "varsity";
  return null;
}

/** The words of a school's name that pick it out: "Harbor Prep" -> ["harbor", "prep"]. */
function schoolWords(name: string): string[] {
  return name
    .split(/[\s\-/&,.]+/)
    .map(fold)
    .filter((word) => word.length > 1 && !GENERIC.has(word));
}

/** Whether a sheet's name could be this school: any of the school's own words in it. */
export function namesSchool(sheetTeam: string, school: string): boolean {
  const sheet = new Set(schoolWords(sheetTeam));
  const own = schoolWords(school);
  if (own.length === 0) return true;
  return own.some((word) => sheet.has(word)) || sheet.size === 0;
}

export function checkSheet(input: {
  sheetTeam: string | null;
  school: string;
  /** The roster's level; none means varsity. */
  level: Level | "";
  matched: number;
  total: number;
}): SheetCheck {
  const { sheetTeam, school, matched, total } = input;
  const share = total === 0 ? 1 : matched / total;
  if (sheetTeam && !namesSchool(sheetTeam, school) && share < OTHER_TEAM_MATCH_SHARE) {
    return { kind: "other", sheetTeam, unmatched: total - matched, total };
  }
  if (!sheetTeam && total >= UNNAMED_MIN_ROWS && share < UNNAMED_MATCH_SHARE) {
    return { kind: "other", sheetTeam: null, unmatched: total - matched, total };
  }
  const sheetLevel = sheetTeam ? levelIn(sheetTeam) : null;
  const rosterLevel = input.level || "varsity";
  if (sheetTeam && sheetLevel && sheetLevel !== rosterLevel) return { kind: "level", sheetTeam, sheetLevel };
  return { kind: "ok" };
}

/** "varsity", "JV", "freshman": how a level reads in a sentence. */
export function levelWord(level: SheetLevel | ""): string {
  if (level === "" || level === "varsity") return "varsity";
  return level === "jv" ? "JV" : level;
}
