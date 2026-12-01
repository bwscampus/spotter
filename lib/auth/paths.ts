// =============================================================================
// The sign-in screens' addresses (build phase 4), in one place. The emailed
// links land on /auth/verify and /reset-password, which never move.
// =============================================================================

export const SIGN_IN_PATH = "/sign-in";
export const SIGN_UP_PATH = "/sign-up";
export const FORGOT_PATH = "/forgot-password";
export const CHECK_EMAIL_PATH = "/check-email";
/** Where a reset link that has run out sends you: Forgot password, saying so. */
export const EXPIRED_LINK_PATH = `${FORGOT_PATH}?expired=1`;

/** A sign-in screen's address with the booth invite to go back to afterwards, if there is one. */
export function withNext(path: string, next: string | null): string {
  return next ? `${path}?${new URLSearchParams({ next }).toString()}` : path;
}
