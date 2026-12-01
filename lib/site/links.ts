// =============================================================================
// Where the public website's buttons go, in one place.
//
// "Try it free" carries where it was clicked (?from=landing), so sign-up can
// record once which page brought an account in. Sign-up itself is rebuilt in
// build phase 4; until then next.config.ts forwards /sign-up and /sign-in to
// today's /login, and the `from` word rides along in the address.
// =============================================================================

export type SignUpSource = "landing" | "how" | "demo" | "header" | "not_found";

export function signUpHref(from: SignUpSource): string {
  return `/sign-up?from=${from}`;
}

export const SIGN_IN_HREF = "/sign-in";
export const DEMO_HREF = "/demo";
export const HOW_HREF = "/how-it-works";

/** The names offered above the demo board, and whose box each opens (lib/practice/players.ts). */
export const HOME_DEMO_NAMES = [
  { key: "practice-vr7", name: "Whitford" },
  { key: "practice-vr5", name: "Banks" },
  { key: "practice-vr88", name: "Reece" },
  { key: "practice-hp93", name: "Webb" },
  { key: "practice-hp46", name: "Price" },
] as const;

export const DEMO_PAGE_NAMES = [
  { key: "practice-vr7", name: "Whitford" },
  { key: "practice-vr22", name: "Castellano" },
  { key: "practice-vr5", name: "Banks" },
  { key: "practice-vr88", name: "Reece" },
  { key: "practice-hp93", name: "Webb" },
  { key: "practice-hp46", name: "Price" },
  { key: "practice-hp11", name: "Okonkwo" },
  { key: "practice-hp1", name: "Mensah" },
] as const;

/** The home page's slideshow: one more box every few seconds, three open at most, until the visitor touches the board. */
export const HOME_DEMO_SLIDES = ["practice-vr7", "practice-hp93", "practice-vr5", "practice-vr88", "practice-hp11", "practice-vr22"] as const;
export const HOME_DEMO_SLIDE_MS = 2600;
