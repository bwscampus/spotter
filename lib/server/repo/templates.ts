import { cleanTemplate, type BoardTemplate } from "@/lib/live/template";
import { query, queryOne, type Queryable } from "../db";

// =============================================================================
// Your own board (0056; Jed, Dec 6: one each, free). Owner first: one row per
// account, replaced by a new upload.
// =============================================================================

/** The owner's board, or null. */
export async function getTemplate(ownerId: string, client?: Queryable): Promise<BoardTemplate | null> {
  const row = await queryOne<{ spec: unknown }>("select spec from board_templates where owner_id = $1", [ownerId], client);
  return row ? cleanTemplate(row.spec) : null;
}

/**
 * Saves the owner's board, replacing the one they had, and makes it the
 * board its sport opens with. Null when the template isn't a clean one.
 */
export async function saveTemplate(ownerId: string, raw: unknown, client?: Queryable): Promise<BoardTemplate | null> {
  const template = cleanTemplate(raw);
  if (!template) return null;
  const rows = await query(
    `with saved as (
       insert into board_templates (owner_id, sport, spec) values ($1, $2, $3::jsonb)
       on conflict (owner_id) do update set sport = excluded.sport, spec = excluded.spec, updated_at = now()
       returning owner_id
     )
     update users u set board_layouts = u.board_layouts || jsonb_build_object($2::text, 'mine')
       from saved where u.id = saved.owner_id
     returning u.id`,
    [ownerId, template.sport, JSON.stringify(template)],
    client,
  );
  return rows.length ? template : null;
}
