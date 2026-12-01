import type { GamePlayerRow, GameRosterRow } from "@/lib/game/buildGame";
import type { Json } from "@/lib/json";
import type { ScheduleRow } from "@/lib/schedule/types";
import type { SavedSeason, TeamDraft } from "@/lib/rosters/editor";
import { newestAsOf } from "@/lib/game/staleStats";
import { isGender, isLevel, isSport, isSpotMode, type RosterPlayer, type TeamSummary } from "@/lib/rosters/types";
import type { SeasonNumbers } from "@/lib/cards/sportStats";
import type { TeamGame, TeamPlayer } from "@/lib/teams/detail";
import { query, queryOne } from "../db";

// Rosters, always scoped to their owner (Production Standard API-1). Every
// function takes the signed-in user's id first, from the session, and every
// query filters by it, so another account's id simply finds nothing.

export interface LoadedRoster {
  id: string;
  team: TeamDraft;
  players: Array<{ player: RosterPlayer; season: SavedSeason | null }>;
}

/** Every team this account has saved, by school, with how many players each has and whether it has stats and a schedule. */
export async function listRosters(ownerId: string): Promise<TeamSummary[]> {
  const rows = await query<{
    id: string;
    school: string;
    mascot: string | null;
    sport: string;
    gender: string | null;
    level: string | null;
    season: string | null;
    updated_at: Date;
    player_count: number;
    stats_as_of: string[] | null;
    has_stats: boolean;
    has_schedule: boolean;
    color: string | null;
    missing_pronunciations: number;
  }>(
    `select r.id, r.school, r.mascot, r.sport, r.gender, r.level, r.season, r.updated_at, r.primary_color as color,
            (select count(*) from roster_players p where p.roster_id = r.id)::int as player_count,
            (select count(*) from roster_players p where p.roster_id = r.id and cardinality(p.pronunciations) = 0)::int as missing_pronunciations,
            (select array_agg(p.stats_as_of::text) from roster_players p where p.roster_id = r.id) as stats_as_of,
            exists (
              select 1 from roster_players p
               where p.roster_id = r.id and (p.season_stats is not null or p.season_lines <> '{}'::text[])
            ) as has_stats,
            exists (select 1 from schedule_games g where g.team_id = r.id) as has_schedule
       from rosters r
      where r.owner_id = $1
      order by r.school asc, r.season desc`,
    [ownerId],
  );
  return rows.map(({ player_count, updated_at, stats_as_of, has_stats, has_schedule, missing_pronunciations, ...roster }) => ({
    ...roster,
    missingPronunciations: missing_pronunciations,
    updated_at: updated_at.toISOString(),
    playerCount: player_count,
    statsAsOf: newestAsOf(stats_as_of ?? []),
    hasStats: has_stats,
    hasSchedule: has_schedule,
  }));
}

/** The id of this account's team with this roster key, if it has one. */
export async function rosterIdForKey(ownerId: string, rosterKey: string): Promise<string | null> {
  const row = await queryOne<{ id: string }>("select id from rosters where owner_id = $1 and roster_key = $2", [ownerId, rosterKey]);
  return row?.id ?? null;
}

/** One team and its players in roster order, or null if it is not this account's. */
export async function getRoster(ownerId: string, id: string): Promise<LoadedRoster | null> {
  const roster = await queryOne<{
    id: string;
    school: string;
    mascot: string | null;
    sport: string;
    gender: string | null;
    level: string | null;
    season: string | null;
    primary_color: string | null;
  }>("select id, school, mascot, sport, gender, level, season, primary_color from rosters where id = $1 and owner_id = $2", [id, ownerId]);
  if (!roster) return null;

  const rows = await query<{
    jersey: string | null;
    first_name: string | null;
    last_name: string;
    position: string | null;
    grade: string | null;
    height: string | null;
    weight: string | null;
    pronunciations: string[];
    heard_as: string[];
    facts: string[];
    spot_mode: string;
    season_stats: Json | null;
    season_lines: string[];
    stats_as_of: string | null;
    starter: boolean;
  }>(
    `select jersey, first_name, last_name, position, grade, height, weight, pronunciations, heard_as, facts,
            spot_mode, season_stats, season_lines, stats_as_of, starter
       from roster_players
      where roster_id = $1 and owner_id = $2
      order by sort_order asc`,
    [id, ownerId],
  );

  return {
    id: roster.id,
    team: {
      school: roster.school,
      mascot: roster.mascot ?? "",
      sport: isSport(roster.sport) ? roster.sport : "",
      gender: isGender(roster.gender) ? roster.gender : "",
      level: isLevel(roster.level) ? roster.level : "",
      season: roster.season ?? "",
      color: roster.primary_color ?? "",
    },
    players: rows.map((row) => ({
      player: {
        jersey: row.jersey,
        first_name: row.first_name,
        last_name: row.last_name,
        position: row.position,
        grade: row.grade,
        height: row.height,
        weight: row.weight,
        pronunciations: row.pronunciations,
        heard_as: row.heard_as,
        facts: row.facts,
        spot_mode: isSpotMode(row.spot_mode) ? row.spot_mode : "normal",
        starter: row.starter,
        flags: [],
      },
      season:
        row.season_stats !== null || row.season_lines.length > 0 || row.stats_as_of !== null
          ? { season_stats: row.season_stats, season_lines: row.season_lines, stats_as_of: row.stats_as_of }
          : null,
    })),
  };
}

/** One team for the team page: its details, and its players with their ids, in roster order. Null when it isn't this account's. */
export async function getTeamDetail(ownerId: string, id: string): Promise<{ team: TeamSummary & { mascot: string | null }; players: TeamPlayer[] } | null> {
  const teams = await listRosters(ownerId);
  const team = teams.find((each) => each.id === id);
  if (!team) return null;
  const rows = await query<{
    id: string;
    jersey: string | null;
    first_name: string | null;
    last_name: string;
    position: string | null;
    grade: string | null;
    height: string | null;
    weight: string | null;
    pronunciations: string[];
    season_stats: Json | null;
    season_lines: string[];
    stats_as_of: string | null;
  }>(
    `select id, jersey, first_name, last_name, position, grade, height, weight, pronunciations, season_stats, season_lines, stats_as_of::text
       from roster_players
      where roster_id = $1 and owner_id = $2
      order by sort_order asc`,
    [id, ownerId],
  );
  return {
    team,
    players: rows.map((row) => ({
      id: row.id,
      jersey: row.jersey,
      first: row.first_name,
      last: row.last_name,
      position: row.position,
      grade: row.grade,
      height: row.height,
      weight: row.weight,
      pronunciations: row.pronunciations,
      stats: row.season_stats && typeof row.season_stats === "object" && !Array.isArray(row.season_stats) ? (row.season_stats as SeasonNumbers) : null,
      lines: row.season_lines,
      statsAsOf: row.stats_as_of,
    })),
  };
}

/** How many games (set up, under way or ended) use each of this account's teams. */
export async function gamesPerTeam(ownerId: string): Promise<Record<string, number>> {
  const rows = await query<{ roster_id: string; games: number }>(
    `select roster_id, count(*)::int as games
       from (select home_roster_id as roster_id from called_games where owner_id = $1 and home_roster_id is not null
             union all
             select away_roster_id from called_games where owner_id = $1 and away_roster_id is not null) used
      group by roster_id`,
    [ownerId],
  );
  return Object.fromEntries(rows.map((row) => [row.roster_id, row.games]));
}

/** The games that use one team, newest first. Only this account's own games. */
export async function gamesForTeam(ownerId: string, rosterId: string): Promise<TeamGame[]> {
  const rows = await query<{ id: string; date: string; away_school: string | null; home_school: string | null; status: string; away: string | null; home: string | null }>(
    `select g.id, coalesce(g.game_date, (g.started_at at time zone 'UTC')::date)::text as date, g.status,
            coalesce(a.school, g.away_school) as away, coalesce(h.school, g.home_school) as home,
            g.away_school, g.home_school
       from called_games g
       left join rosters a on a.id = g.away_roster_id and a.owner_id = g.owner_id
       left join rosters h on h.id = g.home_roster_id and h.owner_id = g.owner_id
      where g.owner_id = $1 and (g.home_roster_id = $2 or g.away_roster_id = $2)
      order by date desc nulls last
      limit 100`,
    [ownerId, rosterId],
  );
  return rows.map((row) => ({
    id: row.id,
    date: row.date,
    awaySchool: row.away,
    homeSchool: row.home,
    status: row.status === "draft" ? "draft" : row.status === "live" ? "live" : "ended",
  }));
}

/**
 * Sets one player's pronunciations (every way to say the name; none clears
 * them), on a team of this account's. False when the player isn't on that
 * team, or the team isn't this account's.
 */
export async function setPronunciations(ownerId: string, rosterId: string, playerId: string, pronunciations: readonly string[]): Promise<boolean> {
  const rows = await query(
    `update roster_players set pronunciations = $4::text[]
      where id = $1 and roster_id = $2 and owner_id = $3
      returning id`,
    [playerId, rosterId, ownerId, pronunciations],
  );
  if (rows.length === 0) return false;
  // The team's "updated" day moves with it.
  await query("update rosters set updated_at = now() where id = $1 and owner_id = $2", [rosterId, ownerId]);
  return true;
}

/** A team's sport and its players' ids and names, for matching a stats sheet. */
export async function getRosterForStats(
  ownerId: string,
  id: string,
): Promise<{ sport: string; players: Array<{ id: string; jersey: string | null; first_name: string | null; last_name: string }> } | null> {
  const roster = await queryOne<{ sport: string }>("select sport from rosters where id = $1 and owner_id = $2", [id, ownerId]);
  if (!roster) return null;
  const players = await query<{ id: string; jersey: string | null; first_name: string | null; last_name: string }>(
    `select id, jersey, first_name, last_name from roster_players
      where roster_id = $1 and owner_id = $2 order by sort_order asc`,
    [id, ownerId],
  );
  return { sport: roster.sport, players };
}

/** One player as the sound check and the heard-as suggestions read them. */
export type HeardAsPlayerRow = {
  id: string;
  roster_id: string;
  jersey: string | null;
  first_name: string | null;
  last_name: string;
  pronunciations: string[];
  heard_as: string[];
};

/** Every player on up to two of this account's rosters, for the heard-as writers. */
export async function listPlayersForHeardAs(ownerId: string, rosterIds: string[]): Promise<HeardAsPlayerRow[]> {
  return query<HeardAsPlayerRow>(
    `select id, roster_id, jersey, first_name, last_name, pronunciations, heard_as
       from roster_players
      where owner_id = $1 and roster_id = any($2::uuid[])
      order by roster_id, sort_order`,
    [ownerId, rosterIds],
  );
}

/**
 * Changes one player's heard-as forms and/or spotting setting; a field left
 * out is kept. False when the player is not this account's.
 */
export async function updatePlayer(
  ownerId: string,
  playerId: string,
  change: { heard_as?: string[]; spot_mode?: string },
): Promise<boolean> {
  const rows = await query(
    `update roster_players
        set heard_as = coalesce($3::text[], heard_as), spot_mode = coalesce($4, spot_mode)
      where id = $1 and owner_id = $2
      returning id`,
    [playerId, ownerId, change.heard_as ?? null, change.spot_mode ?? null],
  );
  return rows.length > 0;
}

/** Both teams of a game, all their players and both schedules, for lib/game/buildGame.ts. */
export async function getGameRosters(
  ownerId: string,
  ids: string[],
): Promise<{ rosters: GameRosterRow[]; players: GamePlayerRow[]; schedules: ScheduleRow[] }> {
  const rosters = await query<GameRosterRow>(
    "select id, school, mascot, sport, primary_color from rosters where owner_id = $1 and id = any($2::uuid[])",
    [ownerId, ids],
  );
  const players = await query<GamePlayerRow>(
    `select id, roster_id, jersey, first_name, last_name, position, grade, height, weight, pronunciations,
            heard_as, facts, spoken_forms, spot_mode, season_stats, season_lines, stats_as_of, sort_order, starter
       from roster_players
      where owner_id = $1 and roster_id = any($2::uuid[])
      order by sort_order asc`,
    [ownerId, ids],
  );
  // The team panel's schedules (docs/PANEL_SPEC.md), read with the rosters so a
  // game's Start and its Refresh rosters load them once each.
  const schedules = await query<ScheduleRow>(
    `select team_id, game_date::text as game_date, opponent, site, team_score, opponent_score, is_league
       from schedule_games
      where owner_id = $1 and team_id = any($2::uuid[])
      order by game_date asc, created_at asc`,
    [ownerId, ids],
  );
  return { rosters, players, schedules };
}

/** Saves a whole roster through save_roster (one transaction). Returns its id. */
export async function saveRoster(ownerId: string, roster: Json, players: Json): Promise<string> {
  const row = await queryOne<{ id: string }>("select public.save_roster($1, $2::jsonb, $3::jsonb) as id", [
    ownerId,
    JSON.stringify(roster),
    JSON.stringify(players),
  ]);
  return row!.id;
}

/** Replaces a team's season stats through set_season_stats. Returns how many players matched. */
export async function setSeasonStats(ownerId: string, rosterId: string, stats: Json): Promise<number> {
  const row = await queryOne<{ matched: number }>("select public.set_season_stats($1, $2, $3::jsonb) as matched", [
    ownerId,
    rosterId,
    JSON.stringify(stats),
  ]);
  return row!.matched;
}

/** Deletes a team and its players. False when it is not this account's. */
export async function deleteRoster(ownerId: string, id: string): Promise<boolean> {
  const rows = await query("delete from rosters where id = $1 and owner_id = $2 returning id", [id, ownerId]);
  return rows.length > 0;
}
