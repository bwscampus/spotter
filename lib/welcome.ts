// =============================================================================
// Home's welcome line (SPEC, Home Screen: "A rotating message (Welcome Back,
// [User First Name] etc.)"; Jed, Dec 2: a new line each visit).
// =============================================================================

const LINES = [
  (first: string) => `Welcome back, ${first}.`,
  (first: string) => `Good to see you, ${first}.`,
  (first: string) => `Ready for game day, ${first}?`,
  (first: string) => `Your boards are ready, ${first}.`,
  (first: string) => `Back in the booth, ${first}.`,
] as const;

export const WELCOME_COUNT = LINES.length;

/** The first word of the name the account gave, or null. */
export function firstName(name: string | null | undefined): string | null {
  const first = name?.trim().split(/\s+/)[0];
  return first ? first : null;
}

/** Line `index` (wrapped), for this name; "Welcome back." without one. */
export function welcomeLine(name: string | null | undefined, index: number): string {
  const first = firstName(name);
  if (!first) return "Welcome back.";
  return LINES[((index % LINES.length) + LINES.length) % LINES.length](first);
}

/** A line other than the last one shown, so each visit reads different. */
export function nextWelcomeIndex(last: number | null, random: number = Math.random()): number {
  const pick = Math.floor(random * (LINES.length - (last === null ? 0 : 1)));
  return last !== null && pick >= last ? pick + 1 : pick;
}
