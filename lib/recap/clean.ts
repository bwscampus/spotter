import type { TallyRow, TallySnapshot } from "./tally";

// =============================================================================
// A game's counts as they arrive from a browser (End game) or come back out of
// its storage (a reload mid-game): checked before anything trusts them. Ids
// and whole numbers only; anything else is dropped or the whole thing refused.
// =============================================================================

/** More tiles than any game opens: a tile every two seconds for eleven hours. */
export const MAX_TILES = 20_000;
/** More players than two rosters of any sport hold. */
export const MAX_TALLY_PLAYERS = 600;
/** game_recap_players' check (0052). */
export const MAX_COUNT = 9999;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const count = (value: unknown, max: number) => (typeof value === "number" && Number.isFinite(value) ? Math.min(max, Math.max(0, Math.trunc(value))) : 0);

/** The counts, safe to save, or null when they can't be read at all. */
export function cleanTally(input: unknown): TallySnapshot | null {
  if (typeof input !== "object" || input === null) return null;
  const raw = input as { tiles?: unknown; players?: unknown };
  if (!Array.isArray(raw.players) || raw.players.length > MAX_TALLY_PLAYERS) return null;

  const seen = new Set<string>();
  const players: TallyRow[] = [];
  for (const entry of raw.players as unknown[]) {
    if (typeof entry !== "object" || entry === null) continue;
    const row = entry as Record<string, unknown>;
    if (typeof row.id !== "string" || !UUID.test(row.id)) continue;
    const id = row.id.toLowerCase();
    if (seen.has(id)) continue;
    seen.add(id);
    const opened = count(row.opened, MAX_COUNT);
    const cleaned: TallyRow = {
      id,
      said: count(row.said, MAX_COUNT),
      opened,
      tapped: count(row.tapped, MAX_COUNT),
      heldBack: count(row.heldBack, MAX_COUNT),
      // Only a tile voice opened can be closed right away.
      closedFast: Math.min(opened, count(row.closedFast, MAX_COUNT)),
    };
    if (cleaned.said + cleaned.opened + cleaned.tapped + cleaned.heldBack + cleaned.closedFast > 0) players.push(cleaned);
  }
  return { tiles: count(raw.tiles, MAX_TILES), players };
}
