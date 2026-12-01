import { MAX_STAT_LINE_LENGTH, MAX_STAT_LINES } from "@/lib/cards/limits";
import { MAX_FACT_CHARS, MAX_FACTS } from "@/lib/cards/cardFace";
import { FOOTBALL_STAT_KEYS } from "@/lib/cards/statKeys";
import { MAX_HEARD_AS_FORMS, MAX_HEARD_AS_LENGTH } from "@/lib/rosters/heardAs";
import { isCalendarDate, isSite, MAX_GAMES, MAX_OPPONENT_CHARS, MAX_SCORE, type ScheduleSaveGame } from "@/lib/schedule/types";
import { ANNOUNCER_ROLES, cleanOtherSport, MAX_OTHER_SPORTS, type AnnouncerRole } from "@/lib/onboarding/about";
import { SPORTS, type Sport } from "@/lib/rosters/types";
import { MAX_WEARING_CHARS, type DraftFields } from "@/lib/game/drafts";

// Hand-written validators for what the browser sends (Production Standard API-2),
// in the style of papaspuzzles src/lib/validate.ts. They check shape and size;
// the database's own checks (save_roster, clean_season_stats, constraints) stay
// the last word on meaning.

export const MAX_PLAYERS = 300;
const MAX_FIELD = 120;
const MAX_FORMS = 20;
const DATE = /^\d{4}-\d{2}-\d{2}$/;

type Obj = Record<string, unknown>;
const isObj = (value: unknown): value is Obj => typeof value === "object" && value !== null && !Array.isArray(value);
const shortText = (value: unknown, max = MAX_FIELD) => value === null || value === undefined || (typeof value === "string" && value.length <= max);
const textList = (value: unknown, maxItems: number, maxLength: number) =>
  value === undefined ||
  (Array.isArray(value) && value.length <= maxItems && value.every((item) => typeof item === "string" && item.length <= maxLength));
const statsObject = (value: unknown) =>
  value === null ||
  value === undefined ||
  (isObj(value) &&
    Object.keys(value).length <= FOOTBALL_STAT_KEYS.length * 2 &&
    Object.values(value).every((n) => typeof n === "number" && Number.isFinite(n)));
const dateOrNull = (value: unknown) => value === null || value === undefined || (typeof value === "string" && DATE.test(value));

/** PUT /api/rosters: { p_roster, p_players } as lib/rosters/editor.ts toSaveArgs builds it. */
export function isSaveRosterBody(body: unknown): body is { p_roster: Obj; p_players: Obj[] } {
  if (!isObj(body) || !isObj(body.p_roster) || !Array.isArray(body.p_players)) return false;
  const team = body.p_roster;
  if (team.id !== undefined && (typeof team.id !== "string" || !/^[0-9a-f-]{36}$/i.test(team.id))) return false;
  if (!["school", "mascot", "sport", "gender", "level", "season"].every((key) => shortText(team[key]))) return false;
  if (team.primary_color !== undefined && team.primary_color !== null && !(typeof team.primary_color === "string" && /^#[0-9a-f]{6}$/i.test(team.primary_color))) {
    return false;
  }
  if (body.p_players.length > MAX_PLAYERS) return false;
  return body.p_players.every(
    (player) =>
      isObj(player) &&
      typeof player.last_name === "string" &&
      ["jersey", "first_name", "last_name", "position", "grade", "height", "weight", "spot_mode"].every((key) => shortText(player[key])) &&
      textList(player.pronunciations, MAX_FORMS, MAX_FIELD) &&
      textList(player.spoken_forms, MAX_FORMS * 4, MAX_FIELD) &&
      textList(player.heard_as, MAX_HEARD_AS_FORMS, MAX_HEARD_AS_LENGTH) &&
      // An editor loaded before facts (Nov 15) still sends its one storyline; save_roster makes it the one fact.
      (player.storyline === undefined || (typeof player.storyline === "string" && [...player.storyline].length <= MAX_FACT_CHARS)) &&
      (player.facts === undefined || (Array.isArray(player.facts) && player.facts.length <= MAX_FACTS && player.facts.every((fact) => typeof fact === "string" && [...fact].length <= MAX_FACT_CHARS))) &&
      statsObject(player.season_stats) &&
      textList(player.season_lines, MAX_STAT_LINES, MAX_STAT_LINE_LENGTH) &&
      dateOrNull(player.stats_as_of) &&
      (player.starter === undefined || typeof player.starter === "boolean"),
  );
}

/** PUT /api/rosters/[id]/stats: { as_of, players: [{ id, stats, lines }] } as toSetSeasonStatsArgs builds it. */
export function isSeasonStatsBody(body: unknown): body is Obj {
  if (!isObj(body) || !dateOrNull(body.as_of) || !Array.isArray(body.players) || body.players.length > MAX_PLAYERS) return false;
  return body.players.every(
    (entry) =>
      isObj(entry) &&
      typeof entry.id === "string" &&
      /^[0-9a-f-]{36}$/i.test(entry.id) &&
      statsObject(entry.stats) &&
      textList(entry.lines, MAX_STAT_LINES, MAX_STAT_LINE_LENGTH),
  );
}

/** POST /api/games: lib/game/calledGames.ts startedRow. */
export function isStartedGameBody(body: unknown): body is {
  id: string;
  home_roster_id: string;
  away_roster_id: string;
  home_school: string;
  away_school: string;
  sport: string | null;
  stats_enabled: boolean;
} {
  if (!isObj(body)) return false;
  const uuid = (value: unknown) => typeof value === "string" && /^[0-9a-f-]{36}$/i.test(value);
  return (
    uuid(body.id) &&
    uuid(body.home_roster_id) &&
    uuid(body.away_roster_id) &&
    typeof body.home_school === "string" &&
    body.home_school.length <= MAX_FIELD &&
    typeof body.away_school === "string" &&
    body.away_school.length <= MAX_FIELD &&
    shortText(body.sport, 40) &&
    typeof body.stats_enabled === "boolean"
  );
}

/** PATCH /api/games/[id]: lib/game/liveCounts.ts endedRow. */
export function isEndedGameBody(body: unknown): body is {
  ended_at: string;
  mic_seconds: number;
  reconnects: number;
  cards_shown: number;
  cards_removed: number;
  stat_plays_added: number;
  stat_plays_undone: number;
} {
  if (!isObj(body) || typeof body.ended_at !== "string" || Number.isNaN(Date.parse(body.ended_at))) return false;
  const count = (value: unknown) => Number.isInteger(value) && (value as number) >= 0 && (value as number) <= 10_000_000;
  return ["mic_seconds", "reconnects", "cards_shown", "cards_removed", "stat_plays_added", "stat_plays_undone"].every((key) => count(body[key]));
}

/** PATCH /api/players/[id]: one player's heard-as forms, or their spotting setting, or both. */
export function isPlayerPatchBody(body: unknown): body is { heard_as?: string[]; spot_mode?: "normal" | "exact_only" | "off" } {
  if (!isObj(body) || (body.heard_as === undefined && body.spot_mode === undefined)) return false;
  if (Object.keys(body).some((key) => key !== "heard_as" && key !== "spot_mode")) return false;
  if (body.heard_as !== undefined && !(Array.isArray(body.heard_as) && textList(body.heard_as, MAX_HEARD_AS_FORMS, MAX_HEARD_AS_LENGTH))) return false;
  return body.spot_mode === undefined || body.spot_mode === "normal" || body.spot_mode === "exact_only" || body.spot_mode === "off";
}

/**
 * PUT /api/rosters/[id]/schedule: a team's whole schedule, as
 * lib/schedule/review.ts toScheduleSaveBody builds it. set_schedule and the
 * table's checks stay the last word.
 */
export function isScheduleBody(body: unknown): body is { games: ScheduleSaveGame[] } {
  if (!isObj(body) || !Array.isArray(body.games) || body.games.length > MAX_GAMES) return false;
  if (Object.keys(body).some((key) => key !== "games")) return false;
  const score = (value: unknown) => value === null || (Number.isInteger(value) && (value as number) >= 0 && (value as number) <= MAX_SCORE);
  return body.games.every(
    (game) =>
      isObj(game) &&
      isCalendarDate(game.game_date) &&
      typeof game.opponent === "string" &&
      game.opponent.trim().length > 0 &&
      game.opponent.length <= MAX_OPPONENT_CHARS &&
      isSite(game.site) &&
      score(game.team_score) &&
      score(game.opponent_score) &&
      (game.team_score === null) === (game.opponent_score === null) &&
      typeof game.is_league === "boolean",
  );
}

/**
 * PATCH /api/me: "About you" (Nov 3). Either the two answers, each a list of
 * known codes with no repeats, plus (Nov 4) up to MAX_OTHER_SPORTS sports
 * typed under Other, each a short name; or { skip: true }. Nothing else.
 */
export function isAboutBody(body: unknown): body is { sports: Sport[]; roles: AnnouncerRole[]; other_sports?: string[] } | { skip: true } {
  if (!isObj(body)) return false;
  const keys = Object.keys(body);
  if (keys.length === 1 && body.skip === true) return true;
  if (!keys.includes("sports") || !keys.includes("roles") || keys.some((key) => !["sports", "roles", "other_sports"].includes(key))) return false;
  const others = body.other_sports;
  if (
    others !== undefined &&
    !(Array.isArray(others) && others.length <= MAX_OTHER_SPORTS && others.every((label) => typeof label === "string" && cleanOtherSport(label) !== null))
  ) {
    return false;
  }
  const codes = (value: unknown, known: readonly string[]) =>
    Array.isArray(value) &&
    value.length <= known.length &&
    new Set(value).size === value.length &&
    value.every((item) => typeof item === "string" && known.includes(item));
  return codes(body.sports, SPORTS) && codes(body.roles, ANNOUNCER_ROLES);
}

const DRAFT_KEYS = ["game_date", "sport", "away_roster_id", "home_roster_id", "wearing_away", "wearing_home", "share_log"];
const UUID_TEXT = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** A game date the announcer could mean: a real calendar day this century. */
function isGameDate(value: unknown): value is string {
  return typeof value === "string" && isCalendarDate(value) && value >= "2000-01-01" && value <= "2099-12-31";
}

/**
 * POST /api/drafts (create, game_date required) and PATCH /api/drafts/[id]
 * (any of the fields): only the draft's own fields, each in shape. Roster ids
 * are uuids or null (a side cleared); whose they are is the database's check.
 */
export function isDraftBody(body: unknown, mode: "create" | "update"): body is DraftFields {
  if (!isObj(body)) return false;
  if (Object.keys(body).some((key) => !DRAFT_KEYS.includes(key))) return false;
  if (mode === "create" ? !isGameDate(body.game_date) : body.game_date !== undefined && !isGameDate(body.game_date)) return false;
  const roster = (value: unknown) => value === undefined || value === null || (typeof value === "string" && UUID_TEXT.test(value));
  const wearing = (value: unknown) => value === undefined || value === null || (typeof value === "string" && value.length <= MAX_WEARING_CHARS);
  const sport = (value: unknown) => value === undefined || value === null || (typeof value === "string" && (SPORTS as readonly string[]).includes(value));
  if (!roster(body.away_roster_id) || !roster(body.home_roster_id)) return false;
  if (typeof body.away_roster_id === "string" && body.away_roster_id === body.home_roster_id) return false;
  return wearing(body.wearing_away) && wearing(body.wearing_home) && sport(body.sport) && (body.share_log === undefined || typeof body.share_log === "boolean");
}
