import { cleanSetup } from "@/lib/storylines/clean";
import type { StorylineSetup } from "@/lib/storylines/types";
import { callRateFromLines } from "@/lib/callRate";
import { LATE_MS, type GameRow } from "@/lib/games";
import { scoreLabel } from "@/lib/recap/score";
import type { TallySnapshot } from "@/lib/recap/tally";
import type { TeamPlayer } from "@/lib/sameNames";
import { isTimeZone, localDate, type ScheduleRequest } from "@/lib/scheduleGame";
import type { StartChoices } from "@/lib/startGame";
import { query, queryOne, withTransaction, type Queryable } from "../db";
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
       (owner_id, status, started_at, game_date, home_roster_id, away_roster_id, sport, starts_at, time_zone, neutral_site, name_picks, storyline_setup)
     select $1, 'draft', null, $2::date, $3, $4, $5, $6, $7, $8,
            coalesce((select array_agg(p.id) from roster_players p
                       where p.owner_id = $1 and p.roster_id in ($3, $4) and p.id = any($9::uuid[])), '{}'),
            $10::jsonb
     returning id`,
    [
      ownerId,
      localDate(game.startsAt, game.timeZone),
      game.homeId,
      game.awayId,
      home.sport,
      game.startsAt,
      game.timeZone,
      game.neutral,
      game.picks,
      JSON.stringify(game.storylines ?? {}),
    ],
    client,
  );
}

// -----------------------------------------------------------------------------
// The Games tab (Jed, Dec 2): the owner's scheduled and completed games,
// Delete, the reminder switch, and one scheduled game read back for editing.
// A booth partner's own copy of a game (booth_guest) is listed once it ends,
// as a completed game with no recap (Jed, Dec 6); while it's live it belongs
// to the host's game.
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
  booth_guest: boolean;
};

const teamNameSql = (side: "home" | "away") => `
  coalesce(
    (select concat_ws(' ', r.school, r.mascot) from rosters r where r.id = g.${side}_roster_id and r.owner_id = g.owner_id),
    g.${side}_school
  )`;

/**
 * Live games (started, not ended, both teams still there: the live screen
 * opens), scheduled games (drafts with a start time) and completed ones
 * (ended), as the Games tab shows them.
 */
export async function listGames(ownerId: string, client?: Queryable): Promise<GameRow[]> {
  const rows = await query<ListRow>(
    `select g.id, g.status, g.starts_at, g.game_date::text as game_date, g.home_roster_id, g.away_roster_id,
            ${teamNameSql("home")} as home_name, ${teamNameSql("away")} as away_name,
            g.neutral_site, g.reminders, g.home_score, g.away_score, g.booth_guest,
            g.booth_guest or exists (select 1 from booth_members m where m.host_game_id = g.id and m.host_id = g.owner_id and m.state = 'active') as partner
       from called_games g
      where g.owner_id = $1
        and (g.status = 'ended'
             or (not g.booth_guest and g.status = 'draft' and g.starts_at is not null)
             or (not g.booth_guest and g.status = 'live' and g.home_roster_id is not null and g.away_roster_id is not null))`,
    [ownerId],
    client,
  );
  return rows.map((row) => ({
    id: row.id,
    kind: row.status === "draft" ? "scheduled" : row.status === "live" ? "live" : "completed",
    startsAt: row.starts_at ? row.starts_at.toISOString() : null,
    gameDate: row.game_date,
    home: { id: row.home_roster_id, name: row.home_name ?? "Home team" },
    away: { id: row.away_roster_id, name: row.away_name ?? "Away team" },
    neutral: row.neutral_site,
    partner: row.partner,
    reminders: row.reminders,
    // In the order the row names the teams (Jed, Dec 5): away first, or Team 1 first at a neutral site.
    finalScore: scoreLabel(row.neutral_site, row.home_score, row.away_score),
    ...(row.booth_guest ? { guest: true as const } : {}),
  }));
}

/** Deletes one of the owner's games (a booth partner's copy goes with it, 0031), or a partner's own ended copy. False when the owner has no such game. */
export async function deleteGame(ownerId: string, gameId: string, client?: Queryable): Promise<boolean> {
  if (!isTeamId(gameId)) return false;
  const rows = await query(
    "delete from called_games where owner_id = $1 and id = $2 and (not booth_guest or status = 'ended') returning id",
    [ownerId, gameId],
    client,
  );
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
  storylines: StorylineSetup | null;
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
    storyline_setup: unknown;
  }>(
    `select id, home_roster_id, away_roster_id, neutral_site, starts_at, name_picks, storyline_setup from called_games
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
    // A setup that no longer reads (it can't, by 0051's check and cleanSetup) is no setup.
    storylines: cleanSetup(row.storyline_setup)?.setup ?? null,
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
                                where p.owner_id = $1 and p.roster_id in ($4, $5) and p.id = any($10::uuid[])), '{}'),
        -- Not sent (an older page): the saved choices stay.
        storyline_setup = coalesce($11::jsonb, storyline_setup)
      where owner_id = $1 and id = $2 and status = 'draft' and not booth_guest
      returning id`,
    [
      ownerId,
      gameId,
      localDate(game.startsAt, game.timeZone),
      game.homeId,
      game.awayId,
      home.sport,
      game.startsAt,
      game.timeZone,
      game.neutral,
      game.picks,
      game.storylines === undefined ? null : JSON.stringify(game.storylines ?? {}),
    ],
    client,
  );
}

// -----------------------------------------------------------------------------
// Start game and End game (Phase 5, Jed, Dec 3). Starting turns the scheduled
// game's own row live (0025: started_at now, the schools and sport copied in
// from its teams), so its id stays the game's id. A game started from Create
// Game without scheduling gets a new live row. End game marks it ended, and
// it moves to Completed on Games. Both are safe to press twice.
// -----------------------------------------------------------------------------

/** What Start game did: the game is live, or it already ended, or a team is gone. */
export type StartOutcome = { outcome: "live" | "ended" | "team_gone"; id: string };

/**
 * Starts one of the owner's scheduled games, whatever its day (Jed, Dec 7:
 * Start game never opens the test board). A game already live just reopens. Null when the owner has no such game.
 */
export async function startScheduledGame(ownerId: string, gameId: string, client?: Queryable): Promise<StartOutcome | null> {
  if (!isTeamId(gameId)) return null;
  const game = await queryOne<{ status: string; teams: boolean }>(
    `select status, home_roster_id is not null and away_roster_id is not null as teams
       from called_games where owner_id = $1 and id = $2 and not booth_guest`,
    [ownerId, gameId],
    client,
  );
  if (!game) return null;
  if (game.status === "live") return { outcome: "live", id: gameId };
  if (game.status === "ended") return { outcome: "ended", id: gameId };
  if (!game.teams) return { outcome: "team_gone", id: gameId };
  // Called on another day than it was scheduled for (Start game asked), it's filed under the day it was called.
  // A game on its day keeps its own time (lib/games.ts, isGameDay), and so does one that started late, past midnight.
  const started = await queryOne<{ id: string }>(
    `update called_games g set
        status = 'live', started_at = now(), home_school = h.school, away_school = a.school, sport = h.sport,
        starts_at = case when moved.day is null then g.starts_at else now() end,
        game_date = coalesce(moved.day, g.game_date)
       from rosters h, rosters a,
            (select id, case when (starts_at at time zone time_zone)::date <> (now() at time zone time_zone)::date
                              and not (now() >= starts_at and now() - starts_at < make_interval(secs => $3))
                             then (now() at time zone time_zone)::date end as day
               from called_games where owner_id = $1 and id = $2) moved
      where g.owner_id = $1 and g.id = $2 and g.status = 'draft' and not g.booth_guest
        and h.owner_id = g.owner_id and h.id = g.home_roster_id
        and a.owner_id = g.owner_id and a.id = g.away_roster_id
        and moved.id = g.id
      returning g.id`,
    [ownerId, gameId, LATE_MS / 1000],
    client,
  );
  if (started) return { outcome: "live", id: started.id };
  // Changed in between: pressed twice at once (the other press started it), or a team was deleted.
  const after = await queryOne<{ status: string }>("select status from called_games where owner_id = $1 and id = $2", [ownerId, gameId], client);
  if (!after) return null;
  return { outcome: after.status === "draft" ? "team_gone" : after.status === "ended" ? "ended" : "live", id: gameId };
}

/**
 * Saves Create Game's picks and storyline setup on one of the owner's games
 * that's `status` (a draft about to start, or a live game started again).
 * Only what was sent changes; picks not on the game's two teams are dropped.
 */
export async function saveStartChoices(ownerId: string, gameId: string, status: "draft" | "live", choices: StartChoices, client?: Queryable): Promise<void> {
  if (!isTeamId(gameId) || (choices.picks === undefined && choices.storylines === undefined)) return;
  await query(
    `update called_games g set
        name_picks = case when $4 then coalesce((select array_agg(p.id) from roster_players p
                                                  where p.owner_id = $1 and p.roster_id in (g.home_roster_id, g.away_roster_id) and p.id = any($5::uuid[])), '{}')
                          else name_picks end,
        storyline_setup = coalesce($6::jsonb, storyline_setup)
      where g.owner_id = $1 and g.id = $2 and g.status = $3 and not g.booth_guest`,
    [
      ownerId,
      gameId,
      status,
      choices.picks !== undefined,
      choices.picks ?? [],
      choices.storylines === undefined ? null : JSON.stringify(choices.storylines ?? {}),
    ],
    client,
  );
}

/** How long a game started without scheduling counts as the same game when Start game is pressed again for the same two teams. */
export const REOPEN_WITHIN_HOURS = 6;

/**
 * Starts a game Create Game didn't schedule: a new live row for the owner's
 * two teams, dated where the announcer is. The same two teams started again
 * within REOPEN_WITHIN_HOURS, and not ended, reopen that game instead of
 * making a second one. Null when either team isn't the owner's. Two sports
 * are allowed: Create Game warns about it, and the game takes the home team's.
 */
export async function startNewGame(
  ownerId: string,
  game: { homeId: string; awayId: string; neutral: boolean; timeZone: string } & StartChoices,
  client?: Queryable,
): Promise<{ id: string } | null> {
  if (!isTeamId(game.homeId) || !isTeamId(game.awayId) || game.homeId === game.awayId) return null;
  const start = async (db: Queryable) => {
    // One start at a time per matchup, so two tabs pressing Start at once make one game, not two.
    await query("select pg_advisory_xact_lock(hashtext($1))", [`start:${ownerId}:${game.homeId}:${game.awayId}`], db);
    const open = await queryOne<{ id: string }>(
      `select id from called_games
        where owner_id = $1 and status = 'live' and not booth_guest and home_roster_id = $2 and away_roster_id = $3
          and started_at > now() - make_interval(hours => $4)
        order by started_at desc limit 1`,
      [ownerId, game.homeId, game.awayId, REOPEN_WITHIN_HOURS],
      db,
    );
    if (open) {
      // Pressed again from Create Game: the choices made since go with it.
      await saveStartChoices(ownerId, open.id, "live", game, db);
      return open;
    }
    return queryOne<{ id: string }>(
      `insert into called_games
         (owner_id, status, started_at, game_date, home_roster_id, away_roster_id, home_school, away_school, sport, neutral_site, name_picks, storyline_setup)
       select $1, 'live', now(), $5::date, h.id, a.id, h.school, a.school, h.sport, $4,
              coalesce((select array_agg(p.id) from roster_players p
                         where p.owner_id = $1 and p.roster_id in ($2, $3) and p.id = any($6::uuid[])), '{}'),
              $7::jsonb
         from rosters h, rosters a
        where h.owner_id = $1 and h.id = $2 and a.owner_id = $1 and a.id = $3
       returning id`,
      [
        ownerId,
        game.homeId,
        game.awayId,
        game.neutral,
        localDate(new Date(), isTimeZone(game.timeZone) ? game.timeZone : "UTC"),
        game.picks ?? [],
        JSON.stringify(game.storylines ?? {}),
      ],
      db,
    );
  };
  return client ? start(client) : withTransaction(start);
}

/**
 * Ends one of the owner's live games. True when it's ended now or already was;
 * false when the owner has no such game, or it never started.
 *
 * `tally` is the calling laptop's counts for the Post-Game Screen (0052; Jed,
 * Dec 5), already through cleanTally. They're saved in the same statement
 * that ends the game, and only then: a second press, or a second laptop,
 * changes nothing. A player who isn't on one of the game's two teams is
 * dropped. Null (the counts never arrived) ends the game with no recap.
 */
export async function endGame(ownerId: string, gameId: string, tally: TallySnapshot | null = null, client?: Queryable): Promise<boolean> {
  if (!isTeamId(gameId)) return false;
  const counts = tally
    ? JSON.stringify(
        tally.players.map((p) => ({ id: p.id, said: p.said, opened: p.opened, tapped: p.tapped, held_back: p.heldBack, closed_fast: p.closedFast })),
      )
    : null;
  const row = await queryOne<{ status: string }>(
    `with counted as (
       select p.id, p.roster_id, t.said, t.opened, t.tapped, t.held_back, t.closed_fast
         from jsonb_to_recordset(coalesce($3::jsonb, '[]'::jsonb)) as t (id uuid, said int, opened int, tapped int, held_back int, closed_fast int)
         join called_games g on g.owner_id = $1 and g.id = $2
         join roster_players p on p.owner_id = g.owner_id and p.id = t.id and p.roster_id in (g.home_roster_id, g.away_roster_id)
     ),
     ended as (
       update called_games g
          set status = 'ended', ended_at = now(),
              cards_shown = case when $3::jsonb is null then g.cards_shown else $4::int end,
              recap_at = case when $3::jsonb is null then null else now() end,
              recap_home_players = case when $3::jsonb is null then null else (select count(*) from counted c where c.roster_id = g.home_roster_id) end,
              recap_away_players = case when $3::jsonb is null then null else (select count(*) from counted c where c.roster_id = g.away_roster_id) end
        where g.owner_id = $1 and g.id = $2 and g.status = 'live' and not g.booth_guest
        returning g.id, g.owner_id
     ),
     saved as (
       insert into game_recap_players (owner_id, game_id, player_id, said, opened, tapped, held_back, closed_fast)
       select e.owner_id, e.id, c.id, c.said, c.opened, c.tapped, c.held_back, c.closed_fast from ended e cross join counted c
       on conflict do nothing
     )
     select 'ended' as status from ended
     union all
     select status from called_games where owner_id = $1 and id = $2 and status = 'ended' and not booth_guest
     limit 1`,
    [ownerId, gameId, counts, tally?.tiles ?? 0],
    client,
  );
  return row !== null;
}
