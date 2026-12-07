// =============================================================================
// The website's own facts that more than one page says.
// =============================================================================

/** Mail services anyone can sign up to: an address there is someone's own inbox, not StatCast's. */
const PERSONAL_MAIL = /@(gmail|googlemail|yahoo|ymail|outlook|hotmail|live|msn|icloud|me|mac|aol|proton|protonmail|pm|gmx|zoho|yandex|mail)\.[a-z.]+$/i;

/**
 * StatCast's inbox (EMAIL_REPLY_TO): where replies to every email go and where Contact
 * sends. Server only; null when it isn't set.
 */
export function inboxAddress(env: Record<string, string | undefined> = process.env): string | null {
  const address = env.EMAIL_REPLY_TO?.trim() ?? "";
  return /^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(address) ? address : null;
}

/**
 * The inbox as the public pages show it: only an address on StatCast's own domain, never
 * anyone's personal one (Jed's rule: his personal address is never public). Null otherwise,
 * and then Contact and Privacy offer the form alone.
 */
export function contactAddress(env: Record<string, string | undefined> = process.env): string | null {
  const address = inboxAddress(env);
  return address && !PERSONAL_MAIL.test(address) ? address : null;
}

/** How soon a message is answered, as Contact says it. */
export const REPLY_TIME = "usually within two days";
