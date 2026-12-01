// =============================================================================
// Where a new account came from (db/migrations/0035_signup_source.sql).
//
// The website's "Try it free" buttons carry one word (?from=landing), and a
// link to the sign-up page may carry campaign words (?utm_source=...). Sign-up
// saves them once, on the account. Shared by the sign-up page (which reads the
// address) and the routes (which check every word again before saving).
//
// Only codes are kept: a word from a short list, and campaign words made of
// letters, digits, dot, dash and underscore. Nothing typed by a person.
// =============================================================================

export const SIGNUP_SOURCES = ["landing", "how", "demo", "header", "not_found", "booth", "direct"] as const;
export type SignupSource = (typeof SIGNUP_SOURCES)[number];

export interface SignupOrigin {
  source: SignupSource;
  utmSource: string | null;
  utmMedium: string | null;
  utmCampaign: string | null;
}

/** The page word, or "direct" for anything that isn't one of ours. */
export function readSignupSource(value: unknown): SignupSource {
  return SIGNUP_SOURCES.find((source) => source === value) ?? "direct";
}

const UTM = /^[a-z0-9_.-]{1,40}$/;

/** A campaign word, lowercased, or null when it is missing or not a plain code. */
export function cleanUtm(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const word = value.trim().toLowerCase();
  return UTM.test(word) ? word : null;
}

/** Reads all four from anything shaped like a request body or a page's query. */
export function readSignupOrigin(raw: unknown): SignupOrigin {
  const from = (raw ?? {}) as Record<string, unknown>;
  return {
    source: readSignupSource(from.from ?? from.source),
    utmSource: cleanUtm(from.utm_source ?? from.utmSource),
    utmMedium: cleanUtm(from.utm_medium ?? from.utmMedium),
    utmCampaign: cleanUtm(from.utm_campaign ?? from.utmCampaign),
  };
}

/** What the sign-up form and Google's button send with the new account. */
export function signupOriginBody(origin: SignupOrigin): Record<string, string> {
  return {
    from: origin.source,
    ...(origin.utmSource ? { utm_source: origin.utmSource } : {}),
    ...(origin.utmMedium ? { utm_medium: origin.utmMedium } : {}),
    ...(origin.utmCampaign ? { utm_campaign: origin.utmCampaign } : {}),
  };
}
