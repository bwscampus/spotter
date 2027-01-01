// =============================================================================
// An email someone typed: on Sign-In, for a partner's invite, on Contact.
//
// The check is the one Better Auth makes when it's asked for a sign-in link
// (Zod's email). With a looser one here, an address like "todd@gmail.c" got as
// far as the server, and came back as "The link didn't send. Try again."
// =============================================================================

/** The longest address mail can carry. */
const MAX_CHARS = 254;

const EMAIL = /^(?:[A-Za-z0-9_'+-]+\.)*[A-Za-z0-9_'+-]*[A-Za-z0-9_+-]@(?:[A-Za-z0-9][A-Za-z0-9-]*\.)+[A-Za-z]{2,}$/;

export const EMAIL_ERROR = "Enter an email address, like name@example.com.";

export function looksLikeEmail(value: string): boolean {
  return value.length <= MAX_CHARS && EMAIL.test(value);
}

/** Longer than any address with what's below around it: not cleaned, only refused. */
const MAX_TYPED = 1000;

/** Without what a keyboard or a copy adds: spaces, "mailto:", a period or comma at the end, "Todd Pike <...>" around it. */
export function cleanEmail(value: string): string {
  if (value.length > MAX_TYPED) return value;
  const typed = value.replace(/[\u200b-\u200d\u2060\ufeff]/g, "").trim();
  const inside = /<([^<>\s]+)>[,;.]*$/.exec(typed)?.[1] ?? typed;
  return inside.replace(/^mailto:/i, "").replace(/[.,;:]+$/, "");
}
