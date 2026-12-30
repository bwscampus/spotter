// =============================================================================
// The upload engine's limits and what it returns (Phase 3; SPEC, Individual
// Team Section: Upload). Shared by the route, the reader and the tests. No
// file names anywhere: files are known by their place in the upload.
// =============================================================================

/** Jed: "20 MB, 10 files" (BUILD_PROGRESS, Upload limits). */
export const MAX_FILES = 10;
export const MAX_FILE_BYTES = 20 * 1024 * 1024;
/**
 * Every file in one upload together (Jed, Dec 1: "Cap at 90 MB total").
 * Cloudflare refuses a request over 100 MB, and the server has 500 MB of
 * memory for the copies a read makes.
 */
export const MAX_TOTAL_BYTES = 90 * 1024 * 1024;
/** Pasted text, in characters. */
export const MAX_TEXT_CHARS = 50_000;
/** The whole request: the files at their total, the pasted text (up to 4 bytes a character) and the multipart framing. */
export const MAX_BODY_BYTES = MAX_TOTAL_BYTES + 4 * MAX_TEXT_CHARS + 64 * 1024;

import type { SportCode } from "@/lib/onboarding";
import type { PlayerExtra, TeamCard } from "@/lib/yourBoard/contents";

/** What a file turned out to be, from its bytes (never its name). */
export type SourceType = "pdf" | "jpeg" | "png" | "webp" | "heic" | "gif" | "tiff" | "avif" | "xlsx" | "docx" | "doc" | "csv" | "text";

/** A kind of file that isn't taken but can be named, so the person hears what to do instead (lib/uploadWhy.ts). */
export type RefusedFormat = "xls" | "powerpoint" | "opendocument" | "apple" | "zip" | "bmp" | "email" | "link" | "media";

export type UploadKind = "roster" | "stats" | "schedule";
export const UPLOAD_KINDS: readonly UploadKind[] = ["roster", "stats", "schedule"];

export type Level = "varsity" | "jv" | "freshman" | "other";
export type Site = "home" | "away" | "neutral";

export interface Player {
  /** As printed: "0" and "00" are different numbers. */
  number: string | null;
  first: string;
  last: string;
  position: string | null;
  /** Grade or class as printed ("Sr", "11", "R-Fr"). */
  grade: string | null;
  height: string | null;
  weight: string | null;
  /** Only when the file gives one. */
  pronunciation: string | null;
  /** A college roster's high school for the player, when it prints one (Jed, Dec 8). */
  highSchool: string | null;
  /** The model couldn't read the name clearly. */
  unsure: boolean;
  /** Which of the file's teams they're on, when it lists more than one: 1 is the first of `otherTeams`. Absent for the file's own team. */
  team?: number;
}

export interface StatRow {
  number: string | null;
  first: string | null;
  last: string | null;
  /** A game row's date (YYYY-MM-DD when the file makes the year clear) and opponent; null otherwise. */
  date: string | null;
  opponent: string | null;
  /** One per column, as printed; null when the cell is blank. */
  values: (string | null)[];
}

/** Season totals or averages, career totals (Phase 5: milestones), or one game's lines (season highs). */
export type StatScope = "season" | "career" | "game";
export const STAT_SCOPES: readonly StatScope[] = ["season", "career", "game"];

export interface StatTable {
  name: string | null;
  scope: StatScope;
  columns: string[];
  rows: StatRow[];
  /** As a player's `team`. */
  team?: number;
}

/** What a file says about a player beyond the roster and stats (Jed, Dec 28): matched to the team's players like a stats row. */
export interface ExtraRow {
  number: string | null;
  first: string | null;
  last: string | null;
  hometown: string | null;
  bats: string | null;
  throws: string | null;
  extra: PlayerExtra | null;
}

export interface ScheduleGame {
  /** YYYY-MM-DD when the file makes the year clear, otherwise as printed. */
  date: string | null;
  opponent: string;
  score: string | null;
  site: Site | null;
  league: boolean | null;
}

/** The team a file is about: for the team checks, and for onboarding screen 3, which makes the team from it. */
export interface TeamInfo {
  /** The school or college, without "HS" or "High School" (lib/firstBoard.ts cleanTeamName). */
  school: string | null;
  mascot: string | null;
  level: Level | null;
  /** As printed ("Women's Basketball"): what the team checks compare. */
  sport: string | null;
  /** The sport as a code a team is saved with, when the file makes it clear. */
  sportCode: SportCode | null;
  /** "2026-27" when the file gives the season. */
  season: string | null;
  /** The team's main color, "#rrggbb": only from the file (Jed, Dec 29: "don't guess if not there"). */
  color: string | null;
  /** The head coach as printed ("Coach Renata Vasquez" is "Renata Vasquez"), when the file names one. */
  coach: string | null;
  /** The team's own storylines, short headlines about the team or its players, when the file has some (Jed, Dec 3). */
  storylines: string[];
}

/** Another team a file lists players for: the visitors on a game program, the JV under the varsity. */
export type OtherTeam = Pick<TeamInfo, "school" | "mascot" | "level" | "color">;

/** Every failure has a code (LEGACY_NOTES: "every guard in the upload routes has a code"). */
export type FileCode =
  | "unsupported_type"
  | "file_too_large"
  | "file_too_long"
  | "empty_file"
  | "unreadable_file"
  | "locked_file"
  | "nothing_found"
  | "cut_off"
  | "bad_answer"
  | import("@/lib/ai/openrouter").AiCode;

export type FileResult =
  | {
      index: number;
      ok: true;
      source: SourceType;
      kinds: UploadKind[];
      /** What the file is in a few plain words ("a stats sheet"), when it said. */
      looksLike: string | null;
      /** The team the file is about (onboarding screen 3 makes the team from it). */
      team: TeamInfo;
      /** The other teams it lists players for (lib/readTeams.ts takes them apart). */
      otherTeams: OtherTeam[];
      players: Player[];
      stats: StatTable[];
      schedule: ScheduleGame[];
      extras: ExtraRow[];
      /** The team's own boxes on a finished board. */
      cards: TeamCard[];
      /** The notes and team boxes couldn't be read, though the rest was. */
      missedNotes: boolean;
    }
  | {
      index: number;
      ok: false;
      source: SourceType | null;
      code: FileCode;
      /** A kind of file that isn't taken, when it can be named. */
      format?: RefusedFormat;
      /** What a file with nothing for us looks like: "a parking notice". */
      looksLike?: string;
    };

/** A row in a file: players[i], or stats[table].rows[row]. */
export type PlayerRef = { file: number; player: number };
export type StatRowRef = { file: number; table: number; row: number };

export type Problem =
  | { code: "not_on_roster"; row: StatRowRef }
  | { code: "duplicate_number"; number: string; players: PlayerRef[] }
  | { code: "level_mismatch"; files: number[] }
  | { code: "different_team"; files: number[] }
  | { code: "unsure_name"; player: PlayerRef };

export interface UploadResult {
  files: FileResult[];
  problems: Problem[];
}
