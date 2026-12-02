import { callRateFromLines } from "@/lib/callRate";
import type { TeamPlayer } from "@/lib/sameNames";
import { localDate, type ScheduleRequest } from "@/lib/scheduleGame";
import { query, queryOne, type Queryable } from "../db";
import { isTeamId } from "./teams";

// =============================================================================
// Create Game's reads and writes (SPEC, Create Game; Jed, Dec 2). Owner first,
// like teams.ts: another account's team or player is never read, and its id
// is not found.
// =============================================================================

type PlayerRow = { id: string; jersey: string | null; first_name: string | null; last_name: string; season_lines: string[]; sport: string };

/** A team's players for "Same or similar names": who they are, how often their name comes up, their first stat line. Null: no such team. */
export async function namesFor(ownerId: string, teamId: string, client?: Queryable): Promise<TeamPlayer[] | null> {
  if (!isTeamId(teamId)) return null;
  const team = await queryOne<{ sport: string }>("select sport from rosters where owner_id = $1 and id = $2", [ownerId, teamId], client);
  if (!team) return null;
  const rows = await query<PlayerRow>(
    `select p.id, p.jersey, p.first_name, p.last_name, p.season_lines, r.sport
       from roster_players p join rosters r on r.id = p.roster_id and r.owner_id = p.owner_id
      where p.owner_id = $1 and p.roster_id = $2
      order by p.sort_order, p.jersey nulls last, p.last_name`,
    [ownerId, teamId],
    client,
  );
  return rows.map((row) => ({
    id: row.id,
    jersey: row.jersey,
    first: row.first_name,
    last: row.last_name,
    callRate: callRateFromLines(row.sport, row.season_lines),
    statLine: row.season_lines[0] ?? null,
  }));
}

/**
 * Saves a scheduled game: a draft (0025) with its start time, zone, neutral
 * mark and name picks (0046). Both teams must be the owner's; the sport is the
 * home team's. Picks that aren't players of these two teams are dropped.
 * Null when either team isn't the owner's.
 */
export async function scheduleGame(ownerId: string, game: ScheduleRequest, client?: Queryable): Promise<{ id: string } | null> {
  const teams = await query<{ id: string; sport: string }>(
    "select id, sport from rosters where owner_id = $1 and id = any($2::uuid[])",
    [ownerId, [game.homeId, game.awayId]],
    client,
  );
  const home = teams.find((team) => team.id === game.homeId);
  if (!home || !teams.some((team) => team.id === game.awayId)) return null;

  return queryOne<{ id: string }>(
    `insert into called_games
       (owner_id, status, started_at, game_date, home_roster_id, away_roster_id, sport, starts_at, time_zone, neutral_site, name_picks)
     select $1, 'draft', null, $2::date, $3, $4, $5, $6, $7, $8,
            coalesce((select array_agg(p.id) from roster_players p
                       where p.owner_id = $1 and p.roster_id in ($3, $4) and p.id = any($9::uuid[])), '{}')
     returning id`,
    [ownerId, localDate(game.startsAt, game.timeZone), game.homeId, game.awayId, home.sport, game.startsAt, game.timeZone, game.neutral, game.picks],
    client,
  );
}
