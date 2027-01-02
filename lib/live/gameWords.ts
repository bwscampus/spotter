import { normalizeWord } from "@/lib/matching/matcher";

// =============================================================================
// Game words (Jed, Dec 3): words every call says that never open a tile, even
// when the matcher hears a name in them. The practice call's "fourth quarter"
// scored 0.886 against Carter, above the matcher's threshold, and opened him.
// The matcher's scoring and thresholds stay as they are (Jed); the voice step
// takes such a match back before the board sees it (lib/live/voice.ts).
//
// Only a near hearing is taken back. A word that is exactly a player's name
// (a player named Block, say) still opens them: the matcher scores that 1.
// =============================================================================

const WORDS = [
  // The clock and the game.
  "quarter",
  "quarters",
  "half",
  "halftime",
  "period",
  "overtime",
  "inning",
  "innings",
  "set",
  "timeout",
  "clock",
  "seconds",
  "minute",
  "minutes",
  "score",
  "scores",
  "points",
  "lead",
  "leads",
  "tied",
  "game",
  "ball",
  "possession",
  "court",
  "field",
  "corner",
  "wing",
  "baseline",
  "paint",
  "bench",
  "coach",
  // Plays.
  "foul",
  "fouls",
  "fouled",
  "free",
  "throw",
  "shot",
  "rebound",
  "assist",
  "steal",
  "turnover",
  "layup",
  "dunk",
  "jumper",
  "bucket",
  "basket",
  "pass",
  "drive",
  "drives",
  "touchdown",
  "goal",
  "kick",
  "punt",
  "tackle",
  "yards",
  "serve",
  "kill",
  "ace",
  "block",
  "spike",
  "pitch",
  "strike",
  "homer",
  "puck",
  "penalty",
  "power",
];

/** Every game word, as the matcher normalizes words. */
export const GAME_WORDS: ReadonlySet<string> = new Set(WORDS.map(normalizeWord));

/** Is every word in `heard` a game word? ("quarter" yes, "quarter carter" no.) */
export function onlyGameWords(heard: string): boolean {
  const words = heard
    .split(/\s+/)
    .map(normalizeWord)
    .filter((w) => w.length > 0);
  return words.length > 0 && words.every((w) => GAME_WORDS.has(w));
}

/**
 * Everyday words of a call that Deepgram is told to listen for beside the
 * names (Jan 1). Told only names, it heard "Echeverria" in "At guard" and
 * "Ostrander" in "Outlet"; with these it rarely does. Basketball only, the one
 * sport with recorded calls to measure on.
 */
export const CALL_WORDS: Readonly<Partial<Record<string, readonly string[]>>> = {
  basketball: [
    "guard",
    "forward",
    "center",
    "point guard",
    "starting lineups",
    "tip-off",
    "rebound",
    "outlet",
    "putback",
    "jumper",
    "layup",
    "dunk",
    "bucket",
    "three",
    "free throw",
    "assist",
    "steal",
    "block",
    "turnover",
    "foul",
    "timeout",
    "baseline",
    "wing",
    "elbow",
    "paint",
    "top of the key",
    "half court",
    "bench",
    "quarter",
    "halftime",
    "at guard",
    "at forward",
    "at center",
  ],
};
