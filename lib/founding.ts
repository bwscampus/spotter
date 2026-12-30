// =============================================================================
// Founding Announcer card codes (Jed, Dec 7). Pure rules shared by the page, the
// server action and the tests. The benefit itself lives in one place on the
// server: grantFoundingBenefit in lib/server/repo/promo.ts.
// =============================================================================

/** Where a card's code is typed. Codes are never entered anywhere else. */
export const JOIN_PATH = "/join";

/** The words the page shows. One plain line under the field, never a count of codes. */
export const CODE_WORDS = {
  unknown: "We don't recognize that code",
  used: "That code has already been used",
  limit: "Too many tries for now. Please try again later.",
  hasCode: "This account already has a card code",
  broken: "That didn't work. Try again in a moment.",
} as const;

export type CodeProblem = keyof typeof CODE_WORDS;

/** Longest text we look at; anything longer is not a code. */
const MAX_INPUT = 40;

/**
 * However the code was typed ("sc-2774", "SC 2774", "#2774", "Code: SC-2774", fullwidth digits, a letter O for a
 * zero) to SC-####, or null when it can't be a code. A code's four places are always digits, so O, I and L can only
 * be a 0 or a 1 misread.
 */
export function normalizeCode(input: string): string | null {
  if (typeof input !== "string" || input.length > MAX_INPUT) return null;
  const compact = input
    .normalize("NFKC")
    .toUpperCase()
    .replace(/[^\p{L}\p{N}]/gu, "");
  const match = /^(?:CODE)?(?:SC)?([0-9OIL]{4})$/.exec(compact);
  return match ? `SC-${match[1].replace(/O/g, "0").replace(/[IL]/g, "1")}` : null;
}

/** The signed cookie that holds a valid code through sign-in. */
export const CODE_COOKIE = "sc_card_code";
/** How long a saved code waits for sign-in to finish. The emailed link works for 15 minutes; this allows onboarding's pause too. */
export const CODE_COOKIE_SECONDS = 60 * 60;
