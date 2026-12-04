import { liveTeam, type LiveTeam, type PlayerSource, type TeamSource } from "@/lib/live/board";
import { isLayoutKey, savedLayout, type LayoutKey } from "@/lib/live/layouts";
import { query, queryOne, type Queryable } from "../db";
import { schedulesFor } from "./schedule";
import { isTeamId } from "./teams";

// =============================================================================
// The live screen's reads and its one setting (Phase 5, Jed, Dec 3). Owner
// first: another account's game is not found.
// =============================================================================

export interface LiveGame {
  id: string;
  sport: string;
  neutral: boolean;
  /** The game's date, "2026-12-11". */
  date: string | null;
  away: LiveTeam;
  home: LiveTeam;
  /** The board this sport opens with, or null: the picker asks first. */
  layout: LayoutKey | null;
}

type GameRow = {
  id: string;
  status: string;
  sport: string | null;
  neutral_site: boolean;
  game_date: string | null;
  home_roster_id: string | null;
  away_roster_id: string | null;
  board_layouts: unknown;
};

/**
 * One of the owner's live games with everything its board shows: both teams,
 * their players and schedules, and the board this sport opens with. "ended"
 * when the game is over, null when the owner has no such live game (or a team
 * was deleted after it started).
 */
export async function getLiveGame(ownerId: string, gameId: string, client?: Queryable): Promise<LiveGame | "ended" | null> {
  if (!isTeamId(gameId)) return null;
  const game = await queryOne<GameRow>(
    `select g.id, g.status, g.sport, g.neutral_site, g.game_date::text as game_date, g.home_roster_id, g.away_roster_id, u.board_layouts
       from called_games g join users u on u.id = g.owner_id
      where g.owner_id = $1 and g.id = $2 and not g.booth_guest`,
    [ownerId, gameId],
    client,
  );
  if (!game) return null;
  if (game.status === "ended") return "ended";
  if (game.status !== "live" || !game.home_roster_id || !game.away_roster_id) return null;
  const teamIds = [game.home_roster_id, game.away_roster_id];
  const [teams, players, schedules] = await Promise.all([
    query<TeamSource & { sport: string }>(
      "select id, school, mascot, primary_color as color, coach, storylines, sport from rosters where owner_id = $1 and id = any($2::uuid[])",
      [ownerId, teamIds],
      client,
    ),
    query<PlayerSource & { roster_id: string }>(
      `select id, roster_id, jersey, first_name, last_name, position, grade, height, weight, pronunciations, starter, facts, season_lines
         from roster_players where owner_id = $1 and roster_id = any($2::uuid[])
        order by sort_order, jersey nulls last, last_name`,
      [ownerId, teamIds],
      client,
    ),
    schedulesFor(ownerId, teamIds, client),
  ]);
  const home = teams.find((t) => t.id === game.home_roster_id);
  const away = teams.find((t) => t.id === game.away_roster_id);
  if (!home || !away) return null;
  const sport = game.sport ?? home.sport;
  const build = (side: "home" | "away", team: TeamSource) =>
    liveTeam(
      side,
      team,
      players.filter((p) => p.roster_id === team.id),
      schedules.get(team.id) ?? [],
      sport,
      game.game_date,
    );
  return {
    id: game.id,
    sport,
    neutral: game.neutral_site,
    date: game.game_date,
    away: build("away", away),
    home: build("home", home),
    layout: savedLayout(game.board_layouts, sport),
  };
}

/** Remembers the board a sport opens with (the one used last). False when the key isn't one of the sport's boards. */
export async function saveBoardLayout(userId: string, sport: string, key: string, client?: Queryable): Promise<boolean> {
  if (!isLayoutKey(sport, key)) return false;
  const rows = await query(
    "update users set board_layouts = board_layouts || jsonb_build_object($2::text, $3::text) where id = $1 returning id",
    [userId, sport, key],
    client,
  );
  return rows.length > 0;
}

/** The matchup of one of the owner's games, for the post-game page, or null. */
export async function getGameMatchup(
  ownerId: string,
  gameId: string,
  client?: Queryable,
): Promise<{ home: string; away: string; neutral: boolean; status: string } | null> {
  if (!isTeamId(gameId)) return null;
  return queryOne(
    `select coalesce((select concat_ws(' ', r.school, r.mascot) from rosters r where r.id = g.home_roster_id and r.owner_id = g.owner_id), g.home_school, 'Home team') as home,
            coalesce((select concat_ws(' ', r.school, r.mascot) from rosters r where r.id = g.away_roster_id and r.owner_id = g.owner_id), g.away_school, 'Away team') as away,
            g.neutral_site as neutral, g.status
       from called_games g where g.owner_id = $1 and g.id = $2 and not g.booth_guest`,
    [ownerId, gameId],
    client,
  );
}
