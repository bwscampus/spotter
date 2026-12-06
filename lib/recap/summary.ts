import type { TallyRow } from "./tally";
import { missCount, SAID_SHOWN, type MissedRow, type RecapPlayer, type SaidRow } from "./view";

// =============================================================================
// The Post-Game Screen's two lists, from a game's saved counts (SPEC; Jed,
// Dec 5). Plain functions, tested without a browser.
// =============================================================================

export type Counted = Omit<TallyRow, "id"> & { player: RecapPlayer };

const byName = (a: RecapPlayer, b: RecapPlayer) => a.last.localeCompare(b.last) || (a.first ?? "").localeCompare(b.first ?? "") || a.id.localeCompare(b.id);

/** Names said most: both teams together, most first (Jed, Dec 5). */
export function topSaid(rows: readonly Counted[], limit: number = SAID_SHOWN): SaidRow[] {
  return rows
    .filter((row) => row.said > 0)
    .sort((a, b) => b.said - a.said || byName(a.player, b.player))
    .slice(0, limit)
    .map((row) => ({ player: row.player, count: row.said }));
}

/** A tile opened by hand this often, and never by voice, means the name wasn't being heard (Jed, Dec 5). */
export const TAPPED_ONLY_FROM = 2;

/**
 * Missed or unsure (Jed, Dec 5), most missed first. A player is listed for any of:
 * a hearing that came close and was held back; a tile voice opened that was
 * closed right away; a tile opened by hand twice or more with the name never
 * heard. Taps count only for that last reason.
 */
export function missedRows(rows: readonly Counted[]): MissedRow[] {
  return rows
    .map((row) => ({
      player: row.player,
      heldBack: row.heldBack,
      closedFast: row.closedFast,
      tapped: row.tapped >= TAPPED_ONLY_FROM && row.opened === 0 && row.said === 0 ? row.tapped : 0,
    }))
    .filter((row) => missCount(row) > 0)
    .sort((a, b) => missCount(b) - missCount(a) || b.heldBack - a.heldBack || byName(a.player, b.player));
}
