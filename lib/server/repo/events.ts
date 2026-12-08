import { isVisitorEvent, sanitizeProps, type EventName, type EventProps, type WireEvent } from "@/lib/analytics/events";
import { query, queryOne, type Queryable } from "../db";

// =============================================================================
// Recording analytics events (SPEC, Usage Analytics; TECH_RULES 4): codes and
// counts only, filtered by lib/analytics/events.ts on the way in.
//
// Where events are kept: production and testrun2 only. A development machine
// and the e2e run record nothing, unless RECORD_EVENTS=1 (the e2e that checks
// recording sets it), so a week of building never looks like a busy announcer.
//
// Nothing here may ever make an action fail: record() swallows every error,
// and callers don't await anything that could slow the announcer down.
// =============================================================================

export type EventEnv = "production" | "preview";
type Env = Record<string, string | undefined>;

/** Which environment's events these are, or null to keep none. */
export function eventEnv(env: Env = process.env): EventEnv | null {
  const railway = env.RAILWAY_ENVIRONMENT_NAME?.trim();
  if (railway === "production") return "production";
  if (railway) return "preview";
  if (env.RECORD_EVENTS === "1") return "preview";
  return null;
}

/** The commit this server was built from, as Railway gives it, or "unknown". */
export function appVersion(env: Env = process.env): string {
  const sha = env.RAILWAY_GIT_COMMIT_SHA?.trim() ?? "";
  return /^[0-9a-f]{7,40}$/i.test(sha) ? sha.slice(0, 12).toLowerCase() : "unknown";
}

/**
 * Inserts a batch the browser sent (already through parseBatch). owner is null for a
 * visitor who isn't signed in; then only the four visitor events are kept.
 */
export async function insertEvents(ownerId: string | null, sessionId: string, events: WireEvent[], env: EventEnv, client?: Queryable): Promise<number> {
  const rows = ownerId ? events : events.filter((event) => isVisitorEvent(event.name) && event.game_id === null);
  if (rows.length === 0) return 0;
  const inserted = await query<{ id: string }>(
    `insert into app_events (owner_id, at, name, env, app_version, session_id, game_id, props)
     select $1, e.at, e.name, $2, $3, $4, e.game_id, e.props
     from jsonb_to_recordset($5::jsonb) as e(at timestamptz, name text, game_id uuid, props jsonb)
     on conflict do nothing
     returning id`,
    [ownerId, env, appVersion(), sessionId, JSON.stringify(rows)],
    client,
  );
  return inserted.length;
}

/**
 * game_started, once per game however often Start reopens it, and the two events it can
 * mean: the account's second game of its own (the spec's north star), and a booth partner's
 * first game of their own.
 */
export async function recordGameStarted(ownerId: string, gameId: string, how: "scheduled" | "spot"): Promise<void> {
  const env = eventEnv();
  if (!env) return;
  try {
    const row = await queryOne<{ sport: string | null; own: number; guest: boolean; seen: boolean }>(
      `select g.sport,
              (select count(*)::int from called_games c where c.owner_id = $1 and c.status <> 'draft' and not c.booth_guest) as own,
              exists (select 1 from called_games c where c.owner_id = $1 and c.booth_guest) as guest,
              exists (select 1 from app_events e where e.owner_id = $1 and e.game_id = $2 and e.name = 'game_started') as seen
         from called_games g
        where g.owner_id = $1 and g.id = $2 and g.status <> 'draft' and not g.booth_guest`,
      [ownerId, gameId],
    );
    if (!row || row.seen) return;
    await record(ownerId, "game_started", { sport: row.sport, how }, { gameId, env });
    if (row.own === 2) await record(ownerId, "second_game_started", {}, { gameId, env });
    if (row.own === 1 && row.guest) await record(ownerId, "partner_created_own_game", {}, { gameId, env });
  } catch (err) {
    console.warn(`[events] game_started not recorded: ${(err as { code?: string }).code ?? "error"}`);
  }
}

/** The game's tile counts, from End game's tally (lib/recap/tally.ts). */
export type EndCounts = { tiles: number; voice: number; tap: number; closedFast: number } | null;

/**
 * game_ended once per game, with its length in minutes, and the game's tile counts as
 * tile_opened (voice, tap) and tile_closed_fast: one row each, never one per tile.
 */
export async function recordGameEnded(ownerId: string, gameId: string, counts: EndCounts): Promise<void> {
  const env = eventEnv();
  if (!env) return;
  try {
    const row = await queryOne<{ minutes: number | null; seen: boolean }>(
      `select round(extract(epoch from (g.ended_at - g.started_at)) / 60)::int as minutes,
              exists (select 1 from app_events e where e.owner_id = $1 and e.game_id = $2 and e.name = 'game_ended') as seen
         from called_games g
        where g.owner_id = $1 and g.id = $2 and g.status = 'ended' and not g.booth_guest`,
      [ownerId, gameId],
    );
    if (!row || row.seen) return;
    await record(ownerId, "game_ended", { minutes: row.minutes, tiles: counts?.tiles }, { gameId, env });
    if (!counts) return;
    if (counts.voice > 0) await record(ownerId, "tile_opened", { how: "voice", count: counts.voice }, { gameId, env });
    if (counts.tap > 0) await record(ownerId, "tile_opened", { how: "tap", count: counts.tap }, { gameId, env });
    if (counts.closedFast > 0) await record(ownerId, "tile_closed_fast", { count: counts.closedFast }, { gameId, env });
  } catch (err) {
    console.warn(`[events] game_ended not recorded: ${(err as { code?: string }).code ?? "error"}`);
  }
}

/** The session id server-side events carry: all zeros, since there's no browser tab. */
export const SERVER_SESSION = "00000000-0000-0000-0000-000000000000";

/**
 * Records one event the server saw happen. Never throws and never waits on anything the
 * caller needs: an analytics failure is logged by name only and forgotten.
 */
export async function record(
  ownerId: string | null,
  name: EventName,
  props: EventProps = {},
  options: { gameId?: string | null; client?: Queryable; env?: EventEnv | null } = {},
): Promise<void> {
  const env = options.env === undefined ? eventEnv() : options.env;
  if (!env) return;
  try {
    await query(
      `insert into app_events (owner_id, name, env, app_version, session_id, game_id, props)
       values ($1, $2, $3, $4, $5, $6, $7)
       on conflict do nothing`,
      [ownerId, name, env, appVersion(), SERVER_SESSION, options.gameId ?? null, JSON.stringify(sanitizeProps(name, props))],
      options.client,
    );
  } catch (err) {
    console.warn(`[events] ${name} not recorded: ${(err as { code?: string }).code ?? "error"}`);
  }
}
