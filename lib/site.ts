// =============================================================================
// The website's own facts that more than one page says.
// =============================================================================

/**
 * StatCast's inbox, as the pages show it: the forwarding address on the domain that
 * replies to every email go to (EMAIL_REPLY_TO). Never anyone's personal address.
 * Server only; null when it isn't set, and then the pages offer the form alone.
 */
export function contactAddress(env: Record<string, string | undefined> = process.env): string | null {
  const address = env.EMAIL_REPLY_TO?.trim() ?? "";
  return /^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(address) ? address : null;
}

/** How soon a message is answered, as Contact says it. */
export const REPLY_TIME = "usually within two days";
