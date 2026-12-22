// =============================================================================
// What the announcer checked off (Jed, Dec 8), kept in this browser per game so
// a reload mid-game keeps it. Never read or written from the voice path
// (TECH_RULES rule 1): the live screen reads it once when the board is drawn
// and writes it on the announcer's own click. Nothing leaves the laptop, and
// the keys hold a storyline's or a fact's words, so it is never sent or logged
// (rule 4). Only the last few games are kept.
// =============================================================================

const STORAGE_KEY = "statcast.checked";
const KEEP = 3;
/** A game's list stops here: a storyline's words are short and a game has a few dozen at most. */
const MAX_KEYS = 400;

type Stored = Record<string, { at: number; keys: string[] }>;

function read(): Stored {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "{}");
    return typeof parsed === "object" && parsed !== null && !Array.isArray(parsed) ? (parsed as Stored) : {};
  } catch {
    return {};
  }
}

/** What was checked off in this game, or nothing. */
export function readChecked(gameId: string): string[] {
  const keys = read()[gameId]?.keys;
  return Array.isArray(keys) ? keys.filter((key): key is string => typeof key === "string") : [];
}

/** Keeps the list for this game, and drops all but the last few games' lists. */
export function writeChecked(gameId: string, keys: readonly string[], now: number = Date.now()): void {
  try {
    const stored = read();
    if (keys.length === 0) delete stored[gameId];
    else stored[gameId] = { at: now, keys: keys.slice(0, MAX_KEYS) };
    const kept = Object.entries(stored)
      .sort((a, b) => (b[1].at ?? 0) - (a[1].at ?? 0))
      .slice(0, KEEP);
    if (kept.length === 0) localStorage.removeItem(STORAGE_KEY);
    else localStorage.setItem(STORAGE_KEY, JSON.stringify(Object.fromEntries(kept)));
  } catch {
    // Private windows and full storage: the game goes on, and a reload starts the list again.
  }
}
