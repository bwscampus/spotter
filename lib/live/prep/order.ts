// =============================================================================
// The announcer's own order of a team's players (Jed, Dec 22): which section
// each is in, and where. Saved once per game and team and shared by both views
// and the printouts. A player's row id changes with every roster save, so an
// entry names the section the player started in and who they are (surname and
// number, public.roster_player_identity): "bench:bell|3". A two-way player has
// one entry for each section.
// =============================================================================

export type BoardOrder = Record<string, string[]>;
export type TeamOrders = { home: BoardOrder | null; away: BoardOrder | null };
export const NO_ORDERS: TeamOrders = { home: null, away: null };

/** An uploaded board can have a group for every position. */
const MAX_SECTIONS = 40;
const MAX_ENTRIES = 260;
const MAX_ENTRY_CHARS = 120;

/** An order as saved or sent, or null when it isn't one. */
export function cleanOrder(value: unknown): BoardOrder | null {
  if (typeof value !== "object" || value === null || Array.isArray(value)) return null;
  const sections = Object.entries(value);
  if (sections.length === 0 || sections.length > MAX_SECTIONS) return null;
  let entries = 0;
  const out: BoardOrder = {};
  for (const [key, list] of sections) {
    if (!/^[A-Za-z0-9]{1,12}$/.test(key) || !Array.isArray(list)) return null;
    entries += list.length;
    if (entries > MAX_ENTRIES || !list.every((entry) => typeof entry === "string" && entry.length > 0 && entry.length <= MAX_ENTRY_CHARS)) return null;
    out[key] = list as string[];
  }
  return out;
}
