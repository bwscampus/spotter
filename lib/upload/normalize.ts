import { cleanTeamName, MASCOT_MAX } from "@/lib/firstBoard";
import { SPORTS, type SportCode } from "@/lib/onboarding";
import { MAX_COACH, MAX_TEAM_STORYLINES } from "@/lib/teamNotes";
import type { TeamCard } from "@/lib/yourBoard/contents";
import { cleanExtraRows, cleanTeamCards } from "./extras";
import {
  STAT_SCOPES,
  type ExtraRow,
  UPLOAD_KINDS,
  type Level,
  type OtherTeam,
  type Player,
  type ScheduleGame,
  type Site,
  type StatScope,
  type StatTable,
  type TeamInfo,
  type UploadKind,
} from "./types";

// =============================================================================
// The model's answer, checked. Strict output makes the shape near-certain,
// but this is still text from outside: every field is checked, trimmed and
// capped, and anything the wrong type becomes null or is dropped. Nothing is
// invented here either: a missing value stays null.
// =============================================================================

const MAX_FIELD = 120;
const MAX_PLAYERS = 250;
const MAX_TABLES = 30;
const MAX_COLUMNS = 60;
const MAX_ROWS = 250;
const MAX_GAMES = 100;
const MAX_OTHER_TEAMS = 7;
const LEVELS: readonly Level[] = ["varsity", "jv", "freshman", "other"];
// A team's storyline and coach limits live in lib/teamNotes.ts (0050).

export interface FileAnswer {
  kinds: UploadKind[];
  /** "a stats sheet": finishes "This looks like ...". */
  looksLike: string | null;
  team: TeamInfo;
  otherTeams: OtherTeam[];
  players: Player[];
  stats: StatTable[];
  schedule: ScheduleGame[];
  /** From the second read (extras.ts), or sent back by the browser. */
  extras: ExtraRow[];
  cards: TeamCard[];
  missedNotes: boolean;
}

type Json = Record<string, unknown>;
const isObject = (value: unknown): value is Json => typeof value === "object" && value !== null && !Array.isArray(value);
/** A jersey number has a digit in it: "TBD" and "-" are none. A "#" before it or a star after it isn't part of it. */
function jerseyOf(value: unknown): string | null {
  const printed = field(value)?.replace(/^#\s*|\s*\*+$/g, "") ?? null;
  return printed !== null && /\d/.test(printed) ? printed : null;
}

const list = (value: unknown, max: number): unknown[] => (Array.isArray(value) ? value.slice(0, max) : []);

/** A trimmed string, or null when blank or not a string. Inner whitespace is collapsed. */
function field(value: unknown): string | null {
  if (typeof value !== "string" && typeof value !== "number") return null;
  const text = String(value).replace(/\s+/g, " ").trim().slice(0, MAX_FIELD);
  return text === "" ? null : text;
}

function oneOf<T extends string>(value: unknown, allowed: readonly T[]): T | null {
  return typeof value === "string" && (allowed as readonly string[]).includes(value) ? (value as T) : null;
}

const SPORT_CODES = SPORTS.map((sport) => sport.code);

/** The school as StatCast keeps it: no "HS" or "High School" (SPEC), or null. */
function schoolName(value: unknown): string | null {
  const name = field(value);
  return name ? cleanTeamName(name) || null : null;
}

/** "#rrggbb" (lowercase) from "#RRGGBB" or "RRGGBB"; null for anything else. */
export function colorOf(value: unknown): string | null {
  const match = field(value)?.match(/^#?([0-9a-f]{6})$/i);
  return match ? `#${match[1].toLowerCase()}` : null;
}

/** The school without its nickname on the end: "Lakeview Lakers" with mascot "Lakers" is "Lakeview". */
export function withoutMascot(school: string | null, mascot: string | null): string | null {
  if (!school || !mascot) return school;
  const tail = ` ${mascot}`.toLowerCase();
  const name = school.toLowerCase().endsWith(tail) ? school.slice(0, -tail.length).trim() : school;
  return name || school;
}

/** "2026-27" from "2026-27", "26-27", "2026-2027" or "2026–27"; null for anything else. */
export function seasonOf(value: unknown): string | null {
  const match = field(value)?.match(/^(?:20)?(\d{2})\s*[-–/]\s*(?:20)?(\d{2})$/);
  if (!match) return null;
  const [start, end] = [Number(match[1]), Number(match[2])];
  return end === (start + 1) % 100 ? `20${match[1]}-${match[2]}` : null;
}

const MAX_LOOKS_LIKE = 80;
/** "a photo of a sunset", ready to finish a sentence. */
function looksLike(value: unknown): string | null {
  const said = field(value)
    ?.replace(/^this looks like /i, "")
    .replace(/[.\s]+$/, "");
  return said && said.length <= MAX_LOOKS_LIKE ? said : null;
}

/** The parsed answer, or null when it isn't an answer at all. */
export function normalizeAnswer(raw: unknown): FileAnswer | null {
  if (!isObject(raw)) return null;
  const kinds = [
    ...new Set(
      list(raw.kinds, 3)
        .map((kind) => oneOf(kind, UPLOAD_KINDS))
        .filter((kind) => kind !== null),
    ),
  ];
  const team = isObject(raw.team) ? raw.team : {};
  const mascot = field(team.mascot)?.slice(0, MASCOT_MAX) ?? null;

  const otherTeams = list(raw.other_teams ?? raw.otherTeams, MAX_OTHER_TEAMS).map((item): OtherTeam => {
    const other = isObject(item) ? item : {};
    const nickname = field(other.mascot)?.slice(0, MASCOT_MAX) ?? null;
    return {
      school: withoutMascot(schoolName(other.school), nickname),
      mascot: nickname,
      level: oneOf<Level>(other.level, LEVELS),
      color: colorOf(other.color),
    };
  });
  /** { team } when a player or table belongs to one of the other teams; one that isn't listed is the file's own. */
  const teamOf = (item: Json): { team?: number } =>
    typeof item.team === "number" && Number.isInteger(item.team) && item.team > 0 && item.team <= otherTeams.length ? { team: item.team } : {};

  const players: Player[] = [];
  for (const item of list(raw.players, MAX_PLAYERS)) {
    if (!isObject(item)) continue;
    const first = field(item.first) ?? "";
    const last = field(item.last) ?? "";
    if (first === "" && last === "") continue;
    players.push({
      number: jerseyOf(item.number),
      first,
      last,
      position: field(item.position),
      grade: field(item.grade),
      height: field(item.height),
      weight: field(item.weight),
      pronunciation: field(item.pronunciation),
      // The model's answer says high_school; a result already read and sent back by the browser says highSchool.
      highSchool: field(item.high_school ?? item.highSchool),
      unsure: item.unsure === true,
      ...teamOf(item),
    });
  }

  const stats: StatTable[] = [];
  for (const item of list(raw.stats, MAX_TABLES)) {
    if (!isObject(item)) continue;
    // A table from an older answer, before scopes (Phase 5), is a season's.
    const scope = oneOf<StatScope>(item.scope, STAT_SCOPES) ?? "season";
    const columns = list(item.columns, MAX_COLUMNS).map((column) => field(column) ?? "");
    const rows = list(item.rows, MAX_ROWS).flatMap((row) => {
      if (!isObject(row)) return [];
      const number = jerseyOf(row.number);
      const first = field(row.first);
      const last = field(row.last);
      if (number === null && first === null && last === null) return [];
      const given = list(row.values, MAX_COLUMNS);
      // One value per column: a short row is padded with blanks, never filled.
      const values = columns.map((_, i) => field(given[i]));
      return [{ number, first, last, date: scope === "game" ? field(row.date) : null, opponent: scope === "game" ? field(row.opponent) : null, values }];
    });
    if (columns.length === 0 || rows.length === 0) continue;
    stats.push({ name: field(item.name), scope, columns, rows, ...teamOf(item) });
  }

  const schedule: ScheduleGame[] = [];
  for (const item of list(raw.schedule, MAX_GAMES)) {
    if (!isObject(item)) continue;
    const opponent = field(item.opponent);
    if (opponent === null) continue;
    schedule.push({
      date: field(item.date),
      opponent,
      score: field(item.score),
      site: oneOf<Site>(item.site, ["home", "away", "neutral"]),
      league: typeof item.league === "boolean" ? item.league : null,
    });
  }

  return {
    kinds,
    looksLike: looksLike(raw.looks_like ?? raw.looksLike),
    team: {
      school: withoutMascot(schoolName(team.school), mascot),
      mascot,
      level: oneOf<Level>(team.level, LEVELS),
      sport: field(team.sport),
      sportCode: oneOf<SportCode>(team.sport_code, SPORT_CODES),
      season: seasonOf(team.season),
      color: colorOf(team.color),
      coach:
        field(team.coach)
          ?.replace(/^coach\s+/i, "")
          .slice(0, MAX_COACH) || null,
      storylines: [...new Set(list(team.storylines, 20).flatMap((line) => field(line) ?? []))].slice(0, MAX_TEAM_STORYLINES),
    },
    otherTeams,
    players,
    stats,
    schedule,
    extras: cleanExtraRows(raw.extras),
    cards: cleanTeamCards(raw.cards),
    missedNotes: raw.missedNotes === true,
  };
}

/** A player's high school as a tile fact: "Lincoln" is "Lincoln HS", "Lincoln High School" stays. At most 80 characters (db player_facts_fit). */
export function highSchoolFact(name: string | null): string | null {
  const school = name?.replace(/\s+/g, " ").trim();
  if (!school) return null;
  return (/\b(hs|high|prep|academy|school)\b/i.test(school) ? school : `${school} HS`).slice(0, 80);
}
