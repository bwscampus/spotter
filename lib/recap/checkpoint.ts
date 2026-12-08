import { cleanTally } from "./clean";
import type { TallySnapshot } from "./tally";

// =============================================================================
// A live game's counts, kept in this browser so a reload mid-game doesn't lose
// them (Jed, Dec 5). Player ids and counts only, for the last few games; the
// newest save of a game replaces its last one. Storage is never touched on the
// voice path (TECH_RULES rule 1): the live screen saves from a timer and when
// the page is left, and test/cardPathIsolation.test.ts holds it to that.
// =============================================================================

const STORAGE_KEY = "spotter.recapTally.v1";
/** Games kept: the one being called, and a couple left open in other tabs. */
const KEEP = 3;

type Stored = Record<string, { at: number; tally: unknown }>;

function read(): Stored {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "{}");
    return typeof parsed === "object" && parsed !== null && !Array.isArray(parsed) ? (parsed as Stored) : {};
  } catch {
    return {};
  }
}

function write(stored: Stored) {
  try {
    if (Object.keys(stored).length === 0) localStorage.removeItem(STORAGE_KEY);
    else localStorage.setItem(STORAGE_KEY, JSON.stringify(stored));
  } catch {
    // Private windows and full storage: the game goes on, and a reload starts the counts again.
  }
}

/** The counts this browser last saved for a game, or null. */
export function readCheckpoint(gameId: string): TallySnapshot | null {
  return cleanTally(read()[gameId]?.tally);
}

export function writeCheckpoint(gameId: string, tally: TallySnapshot, now: number = Date.now()) {
  const stored = { ...read(), [gameId]: { at: now, tally } };
  const newest = Object.entries(stored)
    .sort(([, a], [, b]) => (b?.at ?? 0) - (a?.at ?? 0))
    .slice(0, KEEP);
  write(Object.fromEntries(newest));
}

export function clearCheckpoint(gameId: string) {
  const stored = read();
  if (!(gameId in stored)) return;
  delete stored[gameId];
  write(stored);
}
