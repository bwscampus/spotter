import type { Saved } from "./said/grays";
import { ID } from "./said/items";

// =============================================================================
// What is gray on the live board (Jed, Dec 8 and Jan 1), kept in this browser
// per game so a reload mid-game keeps it: what was clicked, what was said, and
// what was clicked back (lib/live/said/grays.ts). Never read or written from
// the voice path (TECH_RULES rule 1): the live screen reads it once when the
// board is drawn, and writes it on a click, or after paint when something was
// said. It holds short ids, never a storyline's or a fact's words. Only the
// last few games are kept.
// =============================================================================

const STORAGE_KEY = "statcast.checked";
const KEEP = 3;
/** A game's lists stop here, newest kept: a whole game's storylines, stats and facts said out loud are far fewer. */
const MAX_IDS = 400;

const LISTS = ["click", "voice", "off", "back"] as const;
type Stored = Record<string, { at: number } & Partial<Record<(typeof LISTS)[number], unknown>>>;

function read(): Stored {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "{}");
    if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) return {};
    // A list from before Jan 1 kept the words themselves (`keys`): gone from here, and from the browser at the next write.
    return Object.fromEntries(Object.entries(parsed as Stored).filter(([, game]) => game && typeof game === "object" && !("keys" in game)));
  } catch {
    return {};
  }
}

const ids = (value: unknown): string[] =>
  Array.isArray(value) ? value.filter((id): id is string => typeof id === "string" && ID.test(id)).slice(-MAX_IDS) : [];

/** This game's lists, or null when nothing was kept. */
export function readGrays(gameId: string): Saved | null {
  const game = read()[gameId];
  if (!game) return null;
  const saved: Saved = { click: ids(game.click), voice: ids(game.voice), off: ids(game.off), back: ids(game.back) };
  return LISTS.some((list) => saved[list].length) ? saved : null;
}

/** Keeps the lists for this game, and drops all but the last few games' lists. */
export function writeGrays(gameId: string, saved: Saved, now: number = Date.now()): void {
  try {
    const stored = read();
    if (LISTS.every((list) => saved[list].length === 0)) delete stored[gameId];
    else stored[gameId] = { at: now, ...Object.fromEntries(LISTS.map((list) => [list, saved[list].slice(-MAX_IDS)])) };
    const kept = Object.entries(stored)
      .sort((a, b) => (b[1].at ?? 0) - (a[1].at ?? 0))
      .slice(0, KEEP);
    if (kept.length === 0) localStorage.removeItem(STORAGE_KEY);
    else localStorage.setItem(STORAGE_KEY, JSON.stringify(Object.fromEntries(kept)));
  } catch {
    // Private windows and full storage: the game goes on, and a reload starts the list again.
  }
}
