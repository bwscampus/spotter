import type { SportCode } from "./onboarding";

// =============================================================================
// Onboarding screen 3 (SPEC, User Onboarding): the first team and its board,
// as the screen shows them. Shared by the screen, its mockup and the server.
// =============================================================================

/** One player's tile on the first board. */
export interface BoardPlayer {
  number: string | null;
  first: string;
  last: string;
  position: string | null;
  grade: string | null;
  height: string | null;
  weight: string | null;
  /** The player's first stat line, as saved ("PTS 17.7, REB 10.5"), or null. */
  statLine: string | null;
  /** A problem with this player, said plainly ("Shares #7 with Wesley Harrow"), or null. */
  flag: string | null;
}

/** The team as read, with what the file didn't say left null for the screen to ask. */
export interface TeamDraft {
  name: string | null;
  mascot: string | null;
  sport: SportCode | null;
  /** "#rrggbb" when the file shows it: never guessed (Jed, Dec 29). */
  color: string | null;
  /** "2026-27": from the file, or the current season. */
  season: string;
}

/** What the screen shows once the team is made. */
export interface FirstBoard {
  name: string;
  mascot: string;
  sport: SportCode;
  season: string;
  players: BoardPlayer[];
  /** One plain line per problem, shown quietly under the board. */
  notes: string[];
}

export const TEAM_NAME_MAX = 60;
export const MASCOT_MAX = 40;

/**
 * A team name as StatCast keeps it: no "HS" or "High School" (SPEC; "Prep"
 * stays), spaces tidied. "Lakeview High School" is "Lakeview".
 */
export function cleanTeamName(raw: string): string {
  return raw
    .replace(/\b(high[\s-]*school|h\.?\s?s\.?)(?=\s|$|[,.)])/gi, " ")
    .replace(/\s+/g, " ")
    .replace(/^[\s,.-]+|[\s,.-]+$/g, "")
    .trim()
    .slice(0, TEAM_NAME_MAX);
}

/** The season a date falls in: August starts the next one ("2026-27"). */
export function currentSeason(now: Date = new Date()): string {
  const start = now.getUTCMonth() >= 7 ? now.getUTCFullYear() : now.getUTCFullYear() - 1;
  return `${start}-${String((start + 1) % 100).padStart(2, "0")}`;
}

/** A tile's facts, in the roster's own words: position, grade, then height and weight together. */
export function playerFacts(player: Pick<BoardPlayer, "position" | "grade" | "height" | "weight">): string[] {
  const weight = player.weight ? `${player.weight}${/\d$/.test(player.weight) ? " lb" : ""}` : null;
  const size = [player.height, weight].filter(Boolean).join(", ");
  return [player.position, player.grade, size || null].filter((fact): fact is string => Boolean(fact));
}
