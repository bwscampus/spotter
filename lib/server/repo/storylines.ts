import type { GameLine } from "@/lib/firstTeam";
import type { ScheduleSource } from "@/lib/live/board";
import { computeStorylines, type StoryPlayer, type StoryTeam } from "@/lib/storylines/compute";
import { arrange, onAir, onRail } from "@/lib/storylines/setup";
import type { LiveStory, RailStory, StoryAbout, StorySide, Storyline, StorylineSetup } from "@/lib/storylines/types";
import { query, type Queryable } from "../db";
import { schedulesFor } from "./schedule";
import { isTeamId } from "./teams";

// =============================================================================
// A game's storylines from the two teams' saved uploads (Phase 5, Jed, Dec 4),
// for Create Game's Storylines section and the live screen's storyline boards.
// Owner first: another account's team is not found.
// =============================================================================

export type StoryTeamRow = {
  id: string;
  school: string;
  mascot: string | null;
  sport: string;
  storylines: string[];
  stats_at: Date | null;
  schedule_at: Date | null;
  storylines_at: Date | null;
};

export type StoryPlayerRow = {
  id: string;
  roster_id: string;
  who: string;
  jersey: string | null;
  first_name: string | null;
  last_name: string;
  season_lines: string[];
  career_lines: string[];
  game_lines: GameLine[];
};

/** The columns a team's storylines need, beside the live screen's own. */
export const STORY_TEAM_COLUMNS = "stats_at, schedule_at, storylines_at";
export const STORY_PLAYER_COLUMNS = "public.roster_player_identity(last_name, jersey) as who, career_lines, game_lines";

const iso = (at: Date | null) => (at ? at.toISOString() : null);

/** One team as the engine reads it. */
export function storyTeam(side: StorySide, team: StoryTeamRow, players: readonly StoryPlayerRow[], schedule: readonly ScheduleSource[]): StoryTeam {
  return {
    side,
    school: team.school,
    mascot: team.mascot,
    players: players
      .filter((player) => player.roster_id === team.id)
      .map((player): StoryPlayer => ({
        id: player.id,
        who: player.who,
        jersey: player.jersey,
        first: player.first_name,
        last: player.last_name,
        season: player.season_lines,
        career: player.career_lines,
        games: Array.isArray(player.game_lines) ? player.game_lines : [],
      })),
    schedule,
    storylines: team.storylines,
    statsAt: iso(team.stats_at),
    scheduleAt: iso(team.schedule_at),
    storylinesAt: iso(team.storylines_at),
  };
}

/** The announcer's own storylines pointed at their players as saved now (row ids change with every roster save). */
export function withPlayers(setup: StorylineSetup | null, teams: readonly StoryTeam[]): StorylineSetup | null {
  if (!setup) return null;
  const ids = new Map(teams.flatMap((team) => team.players.map((player) => [player.who, player.id] as const)));
  return { ...setup, added: setup.added.map((row) => ({ ...row, playerId: row.who ? (ids.get(row.who) ?? null) : null })) };
}

/** The pinned storylines: every one once for the rail, and each side's own for the boards and sheets that split them. */
export function liveStories(rows: readonly Storyline[], setup: StorylineSetup | null): { rail: RailStory[]; stories: Record<StorySide, LiveStory[]> } {
  const { pinned } = arrange(rows, setup);
  return { rail: onRail(pinned), stories: { home: onAir(pinned, "home"), away: onAir(pinned, "away") } };
}

/** Who a storyline can be about: the two teams, both, and every player. */
export function aboutsFor(home: StoryTeam, away: StoryTeam): StoryAbout[] {
  const name = (team: StoryTeam) => team.mascot || team.school;
  const team = (t: StoryTeam): StoryAbout => ({ value: t.side, label: name(t), side: t.side, playerId: null, who: null });
  const players = (t: StoryTeam): StoryAbout[] =>
    t.players.map((player) => ({
      value: player.id,
      label: `${[player.first, player.last].filter(Boolean).join(" ")}${player.jersey ? ` #${player.jersey}` : ""}, ${name(t)}`,
      side: t.side,
      playerId: player.id,
      who: player.who,
    }));
  return [team(home), team(away), { value: "both", label: "Both teams", side: "both", playerId: null, who: null }, ...players(home), ...players(away)];
}

/** The rows the engine needs for two of the owner's teams. Null when either isn't the owner's. */
export async function loadStoryTeams(
  ownerId: string,
  homeId: string,
  awayId: string,
  client?: Queryable,
): Promise<{ home: StoryTeam; away: StoryTeam; sport: string } | null> {
  if (!isTeamId(homeId) || !isTeamId(awayId) || homeId === awayId) return null;
  const ids = [homeId, awayId];
  const [teams, players, schedules] = await Promise.all([
    query<StoryTeamRow>(
      `select id, school, mascot, sport, storylines, ${STORY_TEAM_COLUMNS} from rosters where owner_id = $1 and id = any($2::uuid[])`,
      [ownerId, ids],
      client,
    ),
    query<StoryPlayerRow>(
      `select id, roster_id, jersey, first_name, last_name, season_lines, ${STORY_PLAYER_COLUMNS}
         from roster_players where owner_id = $1 and roster_id = any($2::uuid[])
        order by sort_order, jersey nulls last, last_name`,
      [ownerId, ids],
      client,
    ),
    schedulesFor(ownerId, ids, client),
  ]);
  const home = teams.find((team) => team.id === homeId);
  const away = teams.find((team) => team.id === awayId);
  if (!home || !away) return null;
  return {
    home: storyTeam("home", home, players, schedules.get(homeId) ?? []),
    away: storyTeam("away", away, players, schedules.get(awayId) ?? []),
    sport: home.sport,
  };
}

/**
 * Create Game's Storylines for two of the owner's teams: every storyline the
 * uploads give, and who an announcer's own can be about. `date` is the game's
 * ("YYYY-MM-DD"): games before it count as played.
 */
export async function storylinesFor(
  ownerId: string,
  homeId: string,
  awayId: string,
  opts: { date: string; timeZone?: string | null },
  client?: Queryable,
): Promise<{ rows: Storyline[]; abouts: StoryAbout[] } | null> {
  const loaded = await loadStoryTeams(ownerId, homeId, awayId, client);
  if (!loaded) return null;
  const { home, away, sport } = loaded;
  return { rows: computeStorylines({ sport, home, away, date: opts.date, timeZone: opts.timeZone }), abouts: aboutsFor(home, away) };
}
