import { mineKey } from "@/lib/live/layouts";
import { cleanBoardName, cleanBoards, cleanSavedBoard, MAX_BOARDS, type SavedBoard } from "@/lib/live/template";
import { query, queryOne, type Queryable } from "../db";
import { isTeamId } from "./teams";

// =============================================================================
// Your own boards (0056, 0057, 0062, 0063; Jed, Dec 7: several, each with a name). Owner
// first: another account's board is never read, changed or deleted.
// =============================================================================

/** Newest first, with the one each sport opens with marked. */
export type MyBoardRow = SavedBoard & { opensWith: boolean };

export async function listBoards(ownerId: string, client?: Queryable): Promise<MyBoardRow[]> {
  const rows = await query<{ id: string; name: string; spec: unknown; opens_with: boolean }>(
    `select t.id, t.name, t.spec, coalesce(u.board_layouts ->> t.sport = 'mine:' || t.id, false) as opens_with
       from board_templates t join users u on u.id = t.owner_id
      where t.owner_id = $1
      order by opens_with desc, t.created_at desc`,
    [ownerId],
    client,
  );
  return cleanBoards(rows).map((board) => ({ ...board, opensWith: rows.find((row) => row.id === board.id)!.opens_with }));
}

/**
 * Saves a new board and makes it the one its sport opens with. "bad" when it
 * isn't a clean board or has no name, "full" when the owner has MAX_BOARDS.
 */
export async function saveBoard(ownerId: string, rawName: unknown, raw: unknown, client?: Queryable): Promise<SavedBoard | "bad" | "full"> {
  const template = cleanSavedBoard(raw);
  const name = cleanBoardName(rawName);
  if (!template || !name) return "bad";
  const row = await queryOne<{ id: string }>(
    `with saved as (
       insert into board_templates (owner_id, sport, spec, name)
       select u.id, $2, $3::jsonb, $4 from users u
        where u.id = $1 and (select count(*) from board_templates t where t.owner_id = u.id) < $5
       returning id, owner_id
     )
     update users u set board_layouts = u.board_layouts || jsonb_build_object($2::text, 'mine:' || saved.id)
       from saved where u.id = saved.owner_id
     returning saved.id`,
    [ownerId, template.sport, JSON.stringify(template), name, MAX_BOARDS],
    client,
  );
  return row ? { id: row.id, name, template } : "full";
}

/** Saves changes to one of the owner's boards, in its own sport. "gone" when it isn't theirs or was deleted. */
export async function updateBoard(ownerId: string, id: string, rawName: unknown, raw: unknown, client?: Queryable): Promise<"saved" | "bad" | "gone"> {
  const layout = cleanSavedBoard(raw);
  const name = cleanBoardName(rawName);
  if (!layout || !name) return "bad";
  if (!isTeamId(id)) return "gone";
  // Its sport can't change: a sport's games open with it by its id.
  const row = await queryOne<{ saved: boolean }>(
    `with own as (select id, sport from board_templates where owner_id = $1 and id = $2),
          saved as (
            update board_templates t set name = $3, spec = $4::jsonb, facts = null, updated_at = now()
              from own where t.owner_id = $1 and t.id = own.id and own.sport = $5
            returning t.id
          )
     select exists (select 1 from saved) as saved from own`,
    [ownerId, id, name, JSON.stringify(layout), layout.sport],
    client,
  );
  return !row ? "gone" : row.saved ? "saved" : "bad";
}

/** Makes one of the owner's boards the one its sport opens with. */
export async function openWithBoard(ownerId: string, id: string, client?: Queryable): Promise<boolean> {
  if (!isTeamId(id)) return false;
  const row = await queryOne(
    `update users u set board_layouts = u.board_layouts || jsonb_build_object(t.sport, $3::text)
       from board_templates t where u.id = $1 and t.owner_id = u.id and t.id = $2
     returning u.id`,
    [ownerId, id, mineKey(id)],
    client,
  );
  return row !== null;
}

export async function renameBoard(ownerId: string, id: string, rawName: unknown, client?: Queryable): Promise<boolean> {
  const name = cleanBoardName(rawName);
  if (!isTeamId(id) || !name) return false;
  const row = await queryOne(
    "update board_templates set name = $3, updated_at = now() where owner_id = $1 and id = $2 returning id",
    [ownerId, id, name],
    client,
  );
  return row !== null;
}

/** Deletes one of the owner's boards. A sport that opened with it asks which board next time (savedLayout). */
export async function deleteBoard(ownerId: string, id: string, client?: Queryable): Promise<boolean> {
  if (!isTeamId(id)) return false;
  return (await queryOne("delete from board_templates where owner_id = $1 and id = $2 returning id", [ownerId, id], client)) !== null;
}
