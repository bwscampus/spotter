import type { FakeSport } from "@/app/dev/styleguide/fakeGames";

// =============================================================================
// Spoken lines for "gray out when said" (Jed, Jan 1), written the way Deepgram
// really sends them (numerals on, no punctuation: ".312" is "3 12", "eight and
// oh" is "8 and o", "fifth" is "5th"). A "|" is where Deepgram split one
// sentence into two final results. Every name is made up (fakeGames.ts).
//
// `gray` is everything the line should turn gray, and nothing else may be:
//   "w-3 Season PTS"      a cell of an open player's table (football and
//                         baseball say which table: "l-9 rush Season YDS")
//   "away Streak"         a number on a team's side board
//   "story:Bell needs"    the storyline that starts with these words
//   "fact:Committed"      the fact that starts with these words
// An empty list is a trap: nothing may turn gray.
// =============================================================================

export type Line = {
  said: string;
  gray: string[];
  /** Said just before, in its own sentence: whoever it names is the last player named, and their tile is open. */
  before?: string;
  /** Closed by hand after `before`. */
  shut?: string[];
  /** The away team's second player has the same last name as the first. */
  twins?: boolean;
};
export type Lines = { sport: FakeSport; lines: Line[] };

export const line = (said: string, gray: string[] = [], more: Omit<Line, "said" | "gray"> = {}): Line => ({ said, gray, ...more });
