import type { RosterPlayer, RosterTeam } from "@/lib/live/stats/box";
import { query, queryOne, type Queryable } from "../db";
import { isTeamId } from "./teams";

// =============================================================================
// A game's live stats feed (0064; Jed, Dec 29): "client/sport", saved on the
// game. Owner first: another account's game, a booth partner's copy, or one
// that isn't basketball is not found.
// =============================================================================

export type StatsGame = { status: string; feed: string | null; gameDate: string | null; home: RosterTeam; away: RosterTeam };
const MINE = "g.owner_id = $1 and g.id = $2 and not g.booth_guest and g.status in ('draft', 'live')";

/** The game, its feed, and both rosters to match it against. */
export async function getStatsGame(ownerId: string, gameId: string, client?: Queryable): Promise<StatsGame | null> {
  if (!isTeamId(gameId)) return null;
  const game = await queryOne<{ status: string; feed: string | null; game_date: string | null; home: string; away: string }>(
    `select g.status, g.live_stats_feed as feed, g.game_date::text as game_date, h.id as home, a.id as away
       from called_games g
       join rosters h on h.id = g.home_roster_id and h.owner_id = g.owner_id
       join rosters a on a.id = g.away_roster_id and a.owner_id = g.owner_id
      where ${MINE} and coalesce(g.sport, h.sport) = 'basketball'`,
    [ownerId, gameId],
    client,
  );
  if (!game) return null;
  const ids = [game.home, game.away];
  const [teams, players] = await Promise.all([
    query<{ id: string; school: string; mascot: string | null }>(
      "select id, school, mascot from rosters where owner_id = $1 and id = any($2::uuid[])",
      [ownerId, ids],
      client,
    ),
    query<RosterPlayer & { roster_id: string }>(
      "select id, roster_id, jersey, last_name as last from roster_players where owner_id = $1 and roster_id = any($2::uuid[])",
      [ownerId, ids],
      client,
    ),
  ]);
  const team = (id: string): RosterTeam => {
    const { school, mascot } = teams.find((t) => t.id === id) ?? { school: "", mascot: null };
    return { school, mascot, players: players.filter((p) => p.roster_id === id).map(({ id: player, jersey, last }) => ({ id: player, jersey, last })) };
  };
  return { status: game.status, feed: game.feed, gameDate: game.game_date, home: team(game.home), away: team(game.away) };
}

/** Whether the live board has a feed to ask. */
export async function hasFeed(ownerId: string, gameId: string, client?: Queryable): Promise<boolean> {
  if (!isTeamId(gameId)) return false;
  const row = await queryOne(`select 1 from called_games g where ${MINE} and g.live_stats_feed is not null`, [ownerId, gameId], client);
  return row !== null;
}

/** Links the game to a feed, or to none. False when the owner has no such game. */
export async function saveFeed(ownerId: string, gameId: string, feed: string | null, client?: Queryable): Promise<boolean> {
  if (!isTeamId(gameId)) return false;
  const rows = await query(`update called_games g set live_stats_feed = $3 where ${MINE} returning g.id`, [ownerId, gameId, feed], client);
  return rows.length > 0;
}
