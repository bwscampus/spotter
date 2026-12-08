// The final score as the Post-Game Screen sends it (SPEC; Jed, Dec 5): both
// numbers, or neither to take the score away. called_games holds each to 0-999
// and refuses one without the other (0047).

export const MAX_SCORE = 999;

/** In the order the page shows the teams: away then home, or Team 1 then Team 2 at a neutral site. */
export type ScoreChange = { first: number; second: number } | { first: null; second: null };

const whole = (value: unknown) => typeof value === "number" && Number.isInteger(value) && value >= 0 && value <= MAX_SCORE;

/** The score to save, or null when it isn't one: half a score, a negative, a decimal, anything over 999. */
export function cleanScore(first: unknown, second: unknown): ScoreChange | null {
  if (first === null && second === null) return { first: null, second: null };
  if (whole(first) && whole(second)) return { first: first as number, second: second as number };
  return null;
}

/**
 * The page's order turned into the table's columns, and back. The page names
 * the away team first, or the home team (Team 1) first at a neutral site
 * (lib/games.ts, matchup).
 */
export function toHomeAway<T>(neutral: boolean, first: T, second: T): { home: T; away: T } {
  return neutral ? { home: first, away: second } : { home: second, away: first };
}

/** "51-58": the score in the order Games names the teams, or null without one. */
export function scoreLabel(neutral: boolean, home: number | null, away: number | null): string | null {
  if (home === null || away === null) return null;
  return neutral ? `${home}-${away}` : `${away}-${home}`;
}
