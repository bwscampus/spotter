import type { PlayerPatch, PlayerRow } from "@/lib/players";
import type { SavedPlayer } from "@/lib/teamUpdate";
import { query, queryOne, type Queryable } from "../db";
import { isTeamId } from "./teams";

// =============================================================================
// A team's players, for the team page: read, edited one cell at a time, added
// and deleted. Owner first, like teams.ts: a team or player of another
// account, or a malformed id, is not found. Every change also dates the team
// (updated_at, and roster_at or stats_at from 0045).
// =============================================================================

type Row = {
  id: string;
  sort_order: number;
  jersey: string | null;
  first_name: string | null;
  last_name: string;
  position: string | null;
  grade: string | null;
  height: string | null;
  weight: string | null;
  pronunciations: string[];
  season_lines: string[];
  facts: string[];
};

const COLUMNS = "id, sort_order, jersey, first_name, last_name, position, grade, height, weight, pronunciations, season_lines, facts";

const toPlayer = (row: Row): PlayerRow => ({
  id: row.id,
  sortOrder: row.sort_order,
  jersey: row.jersey,
  first: row.first_name,
  last: row.last_name,
  position: row.position,
  grade: row.grade,
  height: row.height,
  weight: row.weight,
  pronunciation: row.pronunciations[0] ?? null,
  stats: row.season_lines,
  storylines: row.facts,
});

/** The team's players in the team's order. */
export async function listPlayers(ownerId: string, teamId: string, client?: Queryable): Promise<PlayerRow[]> {
  if (!isTeamId(teamId)) return [];
  const rows = await query<Row>(
    `select ${COLUMNS} from roster_players where owner_id = $1 and roster_id = $2 order by sort_order, jersey nulls last, last_name`,
    [ownerId, teamId],
    client,
  );
  return rows.map(toPlayer);
}

/** Every column save_roster rewrites, for an upload that keeps what was added by hand. */
export async function savedPlayers(ownerId: string, teamId: string, client?: Queryable): Promise<SavedPlayer[]> {
  return query<SavedPlayer>(
    `select jersey, first_name, last_name, position, grade, height, weight, pronunciations, spoken_forms, spot_mode,
            season_stats, season_lines, stats_as_of::text, heard_as, facts, starter, career_lines, game_lines,
            hometown, bats, throws, extra
       from roster_players where owner_id = $1 and roster_id = $2 order by sort_order, jersey nulls last, last_name`,
    [ownerId, teamId],
    client,
  );
}

/**
 * Dates the team. A roster change moves roster_at. Typing stats moves
 * stats_at; deleting or putting back a player never makes the stats look
 * newer, it only clears stats_at once no stats are left.
 */
async function touchTeam(ownerId: string, teamId: string, kind: { roster: boolean; statsTyped: boolean }, client?: Queryable) {
  await query(
    `update rosters r
        set updated_at = now(),
            roster_at = case when $3 then now() else roster_at end,
            stats_at = case
              when not exists (select 1 from roster_players p where p.roster_id = r.id and (cardinality(p.season_lines) > 0 or p.season_stats is not null)) then null
              when $4 then now()
              else stats_at
            end
      where r.id = $2 and r.owner_id = $1`,
    [ownerId, teamId, kind.roster, kind.statsTyped],
    client,
  );
}

const ROSTER_FIELDS = new Set(["jersey", "first", "last", "position", "grade", "height", "weight"]);

/** Saves one edit. False when the owner has no such player on that team. */
export async function updatePlayer(ownerId: string, teamId: string, playerId: string, patch: PlayerPatch, client?: Queryable): Promise<boolean> {
  if (!isTeamId(teamId) || !isTeamId(playerId)) return false;
  const sets: string[] = [];
  const params: unknown[] = [ownerId, teamId, playerId];
  const set = (column: string, value: unknown) => {
    params.push(value);
    sets.push(`${column} = $${params.length}`);
  };
  if ("jersey" in patch) set("jersey", patch.jersey ?? null);
  if ("first" in patch) set("first_name", patch.first ?? null);
  if (patch.last) set("last_name", patch.last);
  if ("position" in patch) set("position", patch.position ?? null);
  if ("grade" in patch) set("grade", patch.grade ?? null);
  if ("height" in patch) set("height", patch.height ?? null);
  if ("weight" in patch) set("weight", patch.weight ?? null);
  if ("pronunciation" in patch) set("pronunciations", patch.pronunciation ? [patch.pronunciation] : []);
  // The importer's numbers (season_stats) are left as they are, so undoing a stats edit gives back exactly what was there.
  if (patch.stats) set("season_lines", patch.stats);
  if (patch.storylines) {
    set("facts", patch.storylines);
    // The column older code still reads (0029): the first storyline.
    set("storyline", patch.storylines[0] ?? "");
  }
  if (sets.length === 0) return (await queryOne("select 1 from roster_players where owner_id = $1 and roster_id = $2 and id = $3", params, client)) !== null;
  const rows = await query(`update roster_players set ${sets.join(", ")} where owner_id = $1 and roster_id = $2 and id = $3 returning id`, params, client);
  if (rows.length === 0) return false;
  await touchTeam(ownerId, teamId, { roster: Object.keys(patch).some((key) => ROSTER_FIELDS.has(key)), statsTyped: "stats" in patch }, client);
  return true;
}

/** Adds a player at the end, or puts a deleted one back as it was (same id and place). Null when the owner has no such team. */
export async function addPlayer(ownerId: string, teamId: string, player: Omit<PlayerRow, "id">, id?: string, client?: Queryable): Promise<PlayerRow | null> {
  if (!isTeamId(teamId) || (id !== undefined && !isTeamId(id))) return null;
  const row = await queryOne<Row>(
    `insert into roster_players (id, roster_id, owner_id, sort_order, jersey, first_name, last_name, position, grade, height, weight,
                                 pronunciations, season_lines, facts, storyline)
     select coalesce($3::uuid, gen_random_uuid()), r.id, r.owner_id,
            coalesce($4::int, (select coalesce(max(sort_order) + 1, 0) from roster_players where roster_id = r.id)),
            $5, $6, $7, $8, $9, $10, $11, $12::text[], $13::text[], $14::text[], coalesce(($14::text[])[1], '')
       from rosters r where r.id = $2 and r.owner_id = $1
     returning ${COLUMNS}`,
    [
      ownerId,
      teamId,
      id ?? null,
      id !== undefined ? (player.sortOrder ?? null) : null,
      player.jersey,
      player.first,
      player.last,
      player.position,
      player.grade,
      player.height,
      player.weight,
      player.pronunciation ? [player.pronunciation] : [],
      player.stats,
      player.storylines,
    ],
    client,
  );
  if (!row) return null;
  await touchTeam(ownerId, teamId, { roster: true, statsTyped: id === undefined && player.stats.length > 0 }, client);
  return toPlayer(row);
}

/** Deletes one player. False when the owner has no such player on that team. */
export async function deletePlayer(ownerId: string, teamId: string, playerId: string, client?: Queryable): Promise<boolean> {
  if (!isTeamId(teamId) || !isTeamId(playerId)) return false;
  const rows = await query("delete from roster_players where owner_id = $1 and roster_id = $2 and id = $3 returning id", [ownerId, teamId, playerId], client);
  if (rows.length === 0) return false;
  await touchTeam(ownerId, teamId, { roster: true, statsTyped: false }, client);
  return true;
}
