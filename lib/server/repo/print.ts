import { matchupOf } from "@/lib/booth/invite";
import type { PrintGame } from "@/lib/print/sheets";
import { printWhen } from "@/lib/print/when";
import { queryOne, type Queryable } from "../db";
import { LIVE_GAME_COLUMNS, liveBoard, type LiveGameRow } from "./live";
import { isTeamId } from "./teams";

// =============================================================================
// Printing a game (SPEC, Print and Sharing; Jed, Dec 6): one of the owner's
// own games, scheduled, live or over, with everything its board shows. Owner
// first: another account's game, a partner's copy of a host's game, or one
// whose team was deleted is not found.
// =============================================================================

export async function getPrintGame(ownerId: string, gameId: string, client?: Queryable): Promise<PrintGame | null> {
  if (!isTeamId(gameId)) return null;
  const row = await queryOne<LiveGameRow & { starts_at: Date | null }>(
    `select ${LIVE_GAME_COLUMNS}, g.starts_at
       from called_games g join users u on u.id = g.owner_id
      where g.owner_id = $1 and g.id = $2 and not g.booth_guest`,
    [ownerId, gameId],
    client,
  );
  if (!row) return null;
  const board = await liveBoard(ownerId, row, client);
  if (!board) return null;
  const name = (team: { school: string; mascot: string }) => [team.school, team.mascot].filter(Boolean).join(" ");
  return {
    sport: board.sport,
    matchup: matchupOf({ home: name(board.home), away: name(board.away), neutral: board.neutral }),
    when: printWhen({ startsAt: row.starts_at, timeZone: row.time_zone, date: row.game_date }),
    away: board.away,
    home: board.home,
    rail: board.rail,
    stories: board.stories,
    orders: board.orders,
    layout: board.layout,
    boards: board.boards,
  };
}

/** True when one of the owner's own games still has both its teams, so its Print page has something to print. */
export async function canPrint(ownerId: string, gameId: string, client?: Queryable): Promise<boolean> {
  if (!isTeamId(gameId)) return false;
  const row = await queryOne<{ ok: boolean }>(
    `select true as ok from called_games g
      where g.owner_id = $1 and g.id = $2 and not g.booth_guest
        and exists (select 1 from rosters r where r.owner_id = g.owner_id and r.id = g.home_roster_id)
        and exists (select 1 from rosters r where r.owner_id = g.owner_id and r.id = g.away_roster_id)`,
    [ownerId, gameId],
    client,
  );
  return row !== null;
}
