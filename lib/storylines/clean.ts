import { MAX_HEADLINE_WORDS, MAX_SUPPORT_CHARS, PINNED_PER_TEAM, wordsIn, type StorylineSetup, type Storyline, type StoryText } from "./types";

// =============================================================================
// A game's storyline setup as the browser sends it (Create Game, Phase 5),
// checked before it's saved: every list and string capped, every headline 8
// words or fewer, at most 12 a team pinned. Kept free of server code, so Create Game
// can check with it too.
// =============================================================================

/** TUNING: caps, well past a real game's list (two teams of storylines, and the announcer's own). */
export const MAX_KEYS = 120;
export const MAX_KEY_CHARS = 120;
export const MAX_EDITS = 60;
export const MAX_ADDED = 40;
/** A headline's 8 words in characters: Create Game checks it too. */
export const MAX_HEADLINE_CHARS = 120;
const MAX_ABOUT_CHARS = 120;

/** What the column takes as text (0051), with room for the spaces Postgres writes between things. */
const MAX_SETUP_CHARS = 22_000;

type Json = Record<string, unknown>;
const isObject = (value: unknown): value is Json => typeof value === "object" && value !== null && !Array.isArray(value);
const tidy = (value: string) => value.replace(/\s+/g, " ").trim();

function keys(value: unknown, max: number): string[] | null {
  if (!Array.isArray(value) || value.length > max) return null;
  if (!value.every((key) => typeof key === "string" && key.length > 0 && key.length <= MAX_KEY_CHARS)) return null;
  return [...new Set(value as string[])];
}

function text(value: unknown): StoryText | null {
  if (!isObject(value) || typeof value.headline !== "string" || typeof value.support !== "string") return null;
  const headline = tidy(value.headline);
  const support = tidy(value.support);
  const words = wordsIn(headline);
  if (words === 0 || words > MAX_HEADLINE_WORDS || headline.length > MAX_HEADLINE_CHARS || support.length > MAX_SUPPORT_CHARS) return null;
  return { headline, support };
}

const SIDES = new Set(["home", "away", "both"]);

/** An announcer's own storyline: the only kind a setup carries whole. */
function added(value: unknown): Storyline | null {
  if (!isObject(value)) return null;
  const words = text(value);
  const { key, side, playerId, who, about } = value;
  if (!words || typeof key !== "string" || !key.startsWith("yours:") || key.length > MAX_KEY_CHARS) return null;
  if (typeof side !== "string" || !SIDES.has(side)) return null;
  if (typeof about !== "string" || !tidy(about) || about.length > MAX_ABOUT_CHARS) return null;
  if ((playerId !== null && typeof playerId !== "string") || (who !== null && typeof who !== "string")) return null;
  if ((typeof who === "string" && who.length > MAX_KEY_CHARS) || (typeof playerId === "string" && playerId.length > MAX_KEY_CHARS)) return null;
  return {
    key,
    kind: "yours",
    side: side as Storyline["side"],
    playerId: playerId as string | null,
    who: who as string | null,
    about: tidy(about),
    ...words,
    source: "Your note",
  };
}

/**
 * The setup, checked; null when it can't be saved. An empty object (what a
 * game holds until a choice is made) is "no setup": `{ setup: null }`.
 */
export function cleanSetup(input: unknown): { setup: StorylineSetup | null } | null {
  if (input === null) return { setup: null };
  if (!isObject(input)) return null;
  if (Object.keys(input).length === 0) return { setup: null };
  const order = keys(input.order, MAX_KEYS);
  const pinned = keys(input.pinned, 2 * PINNED_PER_TEAM);
  const hidden = keys(input.hidden, MAX_KEYS);
  if (!order || !pinned || !hidden) return null;
  if (!isObject(input.edits) || Object.keys(input.edits).length > MAX_EDITS) return null;
  const edits: Record<string, StoryText> = {};
  for (const [key, value] of Object.entries(input.edits)) {
    const words = text(value);
    if (!words || key.length > MAX_KEY_CHARS) return null;
    edits[key] = words;
  }
  if (!Array.isArray(input.added) || input.added.length > MAX_ADDED) return null;
  const mine = input.added.map(added);
  if (mine.some((row) => row === null)) return null;
  return { setup: { order, pinned, hidden, edits, added: mine as Storyline[] } };
}

/** A setup on its way to being saved: the same check, and small enough for the column. One already saved is read with cleanSetup, whatever its size. */
export function setupToSave(input: unknown): { setup: StorylineSetup | null } | null {
  const clean = cleanSetup(input);
  return clean && JSON.stringify(clean.setup).length > MAX_SETUP_CHARS ? null : clean;
}

/** The setup as a game saves it: {} for none. */
export const savedSetup = (setup: StorylineSetup | null): StorylineSetup | Record<string, never> => setup ?? {};
