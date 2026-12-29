// =============================================================================
// How long StatCast keeps things, in one place: the Privacy page says these
// numbers and lib/server/housekeeping.ts deletes by them, so the page can't
// promise one thing while the code does another (test/legal.test.ts).
// =============================================================================

/** Usage events (codes and counts) and the one-tap answers: two years, then deleted. */
export const EVENTS_KEEP_DAYS = 730;

/** A game set up and never started is deleted this many days after its date (0025, delete_stale_drafts). */
export const STALE_DRAFT_DAYS = 14;

/** A sign-in lasts this many days on one browser (lib/server/betterAuth.ts). */
export const SESSION_DAYS = 7;

/** When the Privacy and Terms pages last changed. */
export const LEGAL_UPDATED = "December 29, 2026";
