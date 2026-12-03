import { callRateFromLines } from "@/lib/callRate";
import type { GameRow } from "@/lib/games";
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

// -----------------------------------------------------------------------------
// The Games tab (Jed, Dec 2): the owner's scheduled and completed games,
// Delete, the reminder switch, and one scheduled game read back for editing.
// A booth partner's own copy of a game (booth_guest) isn't listed: it's the
// host's game.
// -----------------------------------------------------------------------------

type ListRow = {
  id: string;
  status: string;
  starts_at: Date | null;
  game_date: string | null;
  home_roster_id: string | null;
  away_roster_id: string | null;
  home_name: string | null;
  away_name: string | null;
  neutral_site: boolean;
  partner: boolean;
  reminders: boolean;
  home_score: number | null;
  away_score: number | null;
};

const teamNameSql = (side: "home" | "away") => `
  coalesce(
    (select concat_ws(' ', r.school, r.mascot) from rosters r where r.id = g.${side}_roster_id and r.owner_id = g.owner_id),
    g.${side}_school
  )`;

/** Scheduled games (drafts with a start time) and completed ones (ended), as the Games tab shows them. */
export async function listGames(ownerId: string, client?: Queryable): Promise<GameRow[]> {
  const rows = await query<ListRow>(
    `select g.id, g.status, g.starts_at, g.game_date::text as game_date, g.home_roster_id, g.away_roster_id,
            ${teamNameSql("home")} as home_name, ${teamNameSql("away")} as away_name,
            g.neutral_site, g.reminders, g.home_score, g.away_score,
            exists (select 1 from booth_members m where m.host_game_id = g.id and m.host_id = g.owner_id and m.state = 'active') as partner
       from called_games g
      where g.owner_id = $1 and not g.booth_guest
        and ((g.status = 'draft' and g.starts_at is not null) or g.status = 'ended')`,
    [ownerId],
    client,
  );
  return rows.map((row) => ({
    id: row.id,
    kind: row.status === "draft" ? "scheduled" : "completed",
    startsAt: row.starts_at ? row.starts_at.toISOString() : null,
    gameDate: row.game_date,
    home: { id: row.home_roster_id, name: row.home_name ?? "Home team" },
    away: { id: row.away_roster_id, name: row.away_name ?? "Away team" },
    neutral: row.neutral_site,
    partner: row.partner,
    reminders: row.reminders,
    finalScore: row.home_score !== null && row.away_score !== null ? `${row.home_score}-${row.away_score}` : null,
  }));
}

/** Deletes one of the owner's games (a booth partner's copy goes with it, 0031). False when the owner has no such game. */
export async function deleteGame(ownerId: string, gameId: string, client?: Queryable): Promise<boolean> {
  if (!isTeamId(gameId)) return false;
  const rows = await query("delete from called_games where owner_id = $1 and id = $2 and not booth_guest returning id", [ownerId, gameId], client);
  return rows.length > 0;
}

/** Turns a scheduled game's reminder emails on or off. False when the owner has no such scheduled game. */
export async function setReminders(ownerId: string, gameId: string, on: boolean, client?: Queryable): Promise<boolean> {
  if (!isTeamId(gameId)) return false;
  const rows = await query(
    "update called_games set reminders = $3 where owner_id = $1 and id = $2 and status = 'draft' and not booth_guest returning id",
    [ownerId, gameId, on],
    client,
  );
  return rows.length > 0;
}

export interface ScheduledGame {
  id: string;
  homeId: string | null;
  awayId: string | null;
  neutral: boolean;
  startsAt: string;
  picks: string[];
}

/** One of the owner's scheduled games, for Create Game to change it, or null. */
export async function getScheduledGame(ownerId: string, gameId: string, client?: Queryable): Promise<ScheduledGame | null> {
  if (!isTeamId(gameId)) return null;
  const row = await queryOne<{
    id: string;
    home_roster_id: string | null;
    away_roster_id: string | null;
    neutral_site: boolean;
    starts_at: Date;
    name_picks: string[];
  }>(
    `select id, home_roster_id, away_roster_id, neutral_site, starts_at, name_picks from called_games
      where owner_id = $1 and id = $2 and status = 'draft' and starts_at is not null and not booth_guest`,
    [ownerId, gameId],
    client,
  );
  if (!row) return null;
  return {
    id: row.id,
    homeId: row.home_roster_id,
    awayId: row.away_roster_id,
    neutral: row.neutral_site,
    startsAt: row.starts_at.toISOString(),
    picks: row.name_picks,
  };
}

/**
 * Changes a scheduled game from Create Game: its teams, start time, zone,
 * neutral mark and picks, by the same rules as scheduleGame. Null when the
 * game or either team isn't the owner's.
 */
export async function updateScheduledGame(ownerId: string, gameId: string, game: ScheduleRequest, client?: Queryable): Promise<{ id: string } | null> {
  if (!isTeamId(gameId)) return null;
  const teams = await query<{ id: string; sport: string }>(
    "select id, sport from rosters where owner_id = $1 and id = any($2::uuid[])",
    [ownerId, [game.homeId, game.awayId]],
    client,
  );
  const home = teams.find((team) => team.id === game.homeId);
  if (!home || !teams.some((team) => team.id === game.awayId)) return null;
  return queryOne<{ id: string }>(
    `update called_games set
        game_date = $3::date, home_roster_id = $4, away_roster_id = $5, sport = $6, starts_at = $7, time_zone = $8, neutral_site = $9,
        name_picks = coalesce((select array_agg(p.id) from roster_players p
                                where p.owner_id = $1 and p.roster_id in ($4, $5) and p.id = any($10::uuid[])), '{}')
      where owner_id = $1 and id = $2 and status = 'draft' and not booth_guest
      returning id`,
    [ownerId, gameId, localDate(game.startsAt, game.timeZone), game.homeId, game.awayId, home.sport, game.startsAt, game.timeZone, game.neutral, game.picks],
    client,
  );
}
