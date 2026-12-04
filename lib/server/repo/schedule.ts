import type { ScheduleSource } from "@/lib/live/board";
import { query, type Queryable } from "../db";
import { isTeamId } from "./teams";

// =============================================================================
// Teams' season schedules (schedule_games, 0020), read for the live screen's
// left column. Owner first: another account's team reads as no games.
// =============================================================================

/** Each of the owner's teams' games, in date order, keyed by team id. A team of another account, or a malformed id, has none. */
export async function schedulesFor(ownerId: string, teamIds: readonly string[], client?: Queryable): Promise<Map<string, ScheduleSource[]>> {
  const ids = teamIds.filter(isTeamId);
  const out = new Map<string, ScheduleSource[]>(ids.map((id) => [id, []]));
  if (!ids.length) return out;
  const rows = await query<ScheduleSource & { team_id: string }>(
    `select team_id, game_date::text as game_date, opponent, site, team_score, opponent_score, is_league
       from schedule_games where owner_id = $1 and team_id = any($2::uuid[])
      order by game_date, created_at`,
    [ownerId, ids],
    client,
  );
  for (const { team_id, ...game } of rows) out.get(team_id)?.push(game);
  return out;
}
