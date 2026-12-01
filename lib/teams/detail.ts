import type { SeasonNumbers } from "@/lib/cards/sportStats";
import type { TeamSummary } from "@/lib/rosters/types";
import { parsePronunciations } from "@/lib/rosters/pronunciations";

// =============================================================================
// What the Teams screens show (design: T-List, T-Detail), as plain data and
// pure rules, shared by the pages, the repo and the tests.
// =============================================================================

/** One player as the team page shows him. `id` is the row's own id, for saving a pronunciation. */
export interface TeamPlayer {
  id: string;
  jersey: string | null;
  first: string | null;
  last: string;
  position: string | null;
  grade: string | null;
  height: string | null;
  weight: string | null;
  /** The first pronunciation is the one shown and edited; any others are kept as they are. */
  pronunciations: string[];
  stats: SeasonNumbers | null;
  lines: string[];
  statsAsOf: string | null;
}

/** A game that uses this team, newest first. */
export interface TeamGame {
  id: string;
  /** "YYYY-MM-DD". */
  date: string;
  awaySchool: string | null;
  homeSchool: string | null;
  status: "draft" | "live" | "ended";
}

/**
 * At most this many characters in the pronunciation box. A player can have more
 * than one way to say his name, comma separated, as in the old editor's "Also
 * said as" box (each one is cut at 40 there), so the box allows a few.
 */
export const MAX_PRONUNCIATION = 200;

/**
 * The pronunciation box as it is kept: each comma-separated way to say the
 * name, trimmed, with repeats dropped (`parsePronunciations`, the same rule
 * the old editor used). An empty box means none. Null when it isn't text, or
 * is too long.
 */
export function readPronunciations(value: unknown): string[] | null {
  if (typeof value !== "string" || value.length > MAX_PRONUNCIATION) return null;
  return parsePronunciations(value.normalize("NFC").replace(/\s+/g, " "));
}

export type NeedsLook = { text: string; tone: "ok" | "warn" };

/** The "Needs a look" column on the teams list: OK, or each thing to fix. */
export function needsALook(team: Pick<TeamSummary, "missingPronunciations" | "hasStats" | "playerCount">): NeedsLook[] {
  const looks: NeedsLook[] = [];
  const missing = team.missingPronunciations ?? 0;
  if (team.playerCount === 0) looks.push({ text: "No players", tone: "warn" });
  if (missing > 0) looks.push({ text: `${missing} ${missing === 1 ? "pronunciation" : "pronunciations"}`, tone: "warn" });
  if (!team.hasStats && team.playerCount > 0) looks.push({ text: "No stats yet", tone: "warn" });
  return looks.length > 0 ? looks : [{ text: "OK", tone: "ok" }];
}

/** "Used in 2 games", "Not used yet". */
export function usedIn(count: number): string {
  if (count === 0) return "Not used yet";
  return `${count} ${count === 1 ? "game" : "games"}`;
}

/** The teams list's search and sport filter. Search matches the school's name, any case. */
export function filterTeams<T extends Pick<TeamSummary, "school" | "sport">>(teams: readonly T[], search: string, sport: string): T[] {
  const words = search.trim().toLowerCase();
  return teams.filter((team) => (sport === "" || team.sport === sport) && (words === "" || team.school.toLowerCase().includes(words)));
}

export const TEAM_TABS = ["roster", "stats", "schedule", "games"] as const;
export type TeamTab = (typeof TEAM_TABS)[number];

export function readTab(value: unknown): TeamTab {
  return TEAM_TABS.find((tab) => tab === value) ?? "roster";
}

export type RosterFilter = "all" | "missing";

/** The roster tab's filter: everyone, or only the players with no pronunciation yet. */
export function filterPlayers(players: readonly TeamPlayer[], filter: RosterFilter): TeamPlayer[] {
  return filter === "missing" ? players.filter((player) => !player.pronunciations[0]) : [...players];
}

/** The newest "as of" date among the players' stats, "YYYY-MM-DD", or null. */
export function statsDate(players: readonly TeamPlayer[]): string | null {
  return players.reduce<string | null>((newest, player) => (player.statsAsOf && (!newest || player.statsAsOf > newest) ? player.statsAsOf : newest), null);
}
