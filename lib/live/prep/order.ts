// =============================================================================
// The announcer's own order of a team's players (Jed, Dec 22): which section
// each is in, and where. Saved once per game and team and shared by both views
// and the printouts. A player's row id changes with every roster save, so an
// entry names the section the player started in and who they are (surname and
// number, public.roster_player_identity): "bench:bell|3". A two-way player has
// one entry for each section.
//
// The rest of what the announcer changed on this game's board is kept with it
// (Jed, Dec 30), under keys no section can have: who was taken off, which
// storylines were, how tall each section is, and whether the teams are flipped.
// So it all comes back after a reload, on a partner's board and on paper.
// =============================================================================

export type BoardOrder = Record<string, string[]>;
export type TeamOrders = { home: BoardOrder | null; away: BoardOrder | null };
export const NO_ORDERS: TeamOrders = { home: null, away: null };

/** An uploaded board can have a group for every position. */
const MAX_SECTIONS = 40;
/** A 60-player roster dragged on the built-in board and on an uploaded one, and everyone on it taken off. */
const MAX_ENTRIES = 420;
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

// -----------------------------------------------------------------------------
// What else was changed
// -----------------------------------------------------------------------------

const GONE = "xGone";
const CUT = "xCut";
const SIZE = "xSize";
const FLIP = "xFlip";
/** The least and the most a section's rows are beside an even share. */
const SIZES = { least: 0.05, most: 20 };

/** Players taken off this game's board, by who they are (Placed.entry's second half). They stay on the roster. */
export const goneFrom = (order: BoardOrder | null | undefined): ReadonlySet<string> => new Set(order?.[GONE] ?? []);
export const withGone = (who: Iterable<string>): BoardOrder => ({ [GONE]: [...new Set(who)] });

/** A storyline's key as it's kept. A key is short; one that somehow isn't is cut the same way every time. */
export const cutKey = (key: string): string => key.slice(0, MAX_ENTRY_CHARS);
export const cutFrom = (order: BoardOrder | null | undefined): ReadonlySet<string> => new Set(order?.[CUT] ?? []);
export const withCut = (keys: Iterable<string>): BoardOrder => ({ [CUT]: [...new Set(keys)].map(cutKey) });

/** How tall each section's rows are beside an even share (1); 0 is down to numbers and names. */
export function sizesOf(order: BoardOrder | null | undefined): Record<string, number> {
  return Object.fromEntries(
    (order?.[SIZE] ?? []).flatMap((entry) => {
      const [, key, value] = entry.match(/^([A-Za-z0-9]{1,12}):(\d{1,2}(?:\.\d{1,3})?)$/) ?? [];
      const n = Number(value);
      return key ? [[key, n === 0 ? 0 : Math.min(SIZES.most, Math.max(SIZES.least, n))]] : [];
    }),
  );
}
export const withSizes = (sizes: Record<string, number>): BoardOrder => ({
  [SIZE]: Object.entries(sizes)
    .filter(([, n]) => n !== 1)
    .map(([key, n]) => `${key}:${Math.round(n * 1000) / 1000}`),
});

/** Whether the teams have changed places. Kept with the home team's own order. */
export const isFlipped = (orders: TeamOrders | null | undefined): boolean => Boolean(orders?.home?.[FLIP]?.length);
export const withFlip = (flipped: boolean): BoardOrder => ({ [FLIP]: flipped ? ["1"] : [] });
