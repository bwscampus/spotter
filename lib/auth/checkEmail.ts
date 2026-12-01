// =============================================================================
// What "Check your email" needs to know: which address the link went to, and
// which kind of link it was. Sign-up and Forgot password leave it here for
// the next page. It lives in this tab's own storage and never in the address
// bar, so an email address is never written into a URL, a history entry or a
// server log.
// =============================================================================

export type EmailLinkKind = "confirm" | "reset";

export interface SentLink {
  email: string;
  kind: EmailLinkKind;
}

const KEY = "sb.check-email";

export function rememberSentLink(link: SentLink): void {
  try {
    sessionStorage.setItem(KEY, JSON.stringify(link));
  } catch {
    // The page still works; it just can't name the address.
  }
}

export function readSentLink(): SentLink | null {
  try {
    const raw: unknown = JSON.parse(sessionStorage.getItem(KEY) ?? "null");
    const link = raw as Partial<SentLink> | null;
    if (!link || typeof link.email !== "string" || (link.kind !== "confirm" && link.kind !== "reset")) return null;
    return { email: link.email, kind: link.kind };
  } catch {
    return null;
  }
}

/** How long each kind of link works, as the page says it. The server's own numbers are in lib/server/emailTokens.ts; a test keeps the two the same. */
export const LINK_LASTS: Record<EmailLinkKind, string> = { confirm: "24 hours", reset: "30 minutes" };

/** Seconds to wait before asking for another email. */
export const RESEND_WAIT_SECONDS = 60;

/** "0:59", "15:00". */
export function clock(seconds: number): string {
  const whole = Math.max(0, Math.ceil(seconds));
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, "0")}`;
}

// One @, something either side, a dot after it. The server's check is the judge.
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export const EMAIL_NOT_RIGHT = "That email is missing something. Check the part after the @.";

/** What to say under an email that can't be right, or null. */
export function emailProblem(value: string): string | null {
  const email = value.trim();
  if (email.length === 0) return "Enter your email.";
  return EMAIL.test(email) ? null : EMAIL_NOT_RIGHT;
}

/** New passwords need this many characters (lib/server/password.ts MIN_PASSWORD_LENGTH; a test keeps the two the same). */
export const NEW_PASSWORD_MIN = 10;
export const PASSWORD_HINT = `At least ${NEW_PASSWORD_MIN} characters. A short sentence works.`;
export const PASSWORD_TOO_SHORT = `Too short. Use at least ${NEW_PASSWORD_MIN} characters.`;
