// =============================================================================
// Where the app's links go, in one place: the header tabs, the Create game
// button, and the bottom bar's links (SPEC, Home Screen and Bottom Bar).
// =============================================================================

export type NavLink = { label: string; href: string };

/** Signed-in Home. The landing page will own `/`. */
export const HOME_PATH = "/home";

/** The header's three tabs, in order. */
export const APP_TABS: readonly NavLink[] = [
  { label: "Home", href: HOME_PATH },
  { label: "Teams", href: "/teams" },
  { label: "Games", href: "/games" },
];

/** Create game opens Games until the Create game screen is built (Jed, Dec 1). */
export const CREATE_GAME_PATH = "/games";

/** The bottom bar's links, in order. */
export const FOOTER_LINKS: readonly NavLink[] = [
  { label: "Privacy", href: "/privacy" },
  { label: "Terms", href: "/terms" },
  { label: "Contact", href: "/contact" },
  { label: "About", href: "/about" },
];

/** The tab a path belongs to (its own page or anything below it), or undefined. */
export function currentTab(pathname: string): NavLink | undefined {
  return APP_TABS.find((tab) => pathname === tab.href || pathname.startsWith(`${tab.href}/`));
}

/** The Sign-In screen. */
export const SIGN_IN_PATH = "/sign-in";

/**
 * Pages that need a signed-in account: each with everything below it. proxy.ts
 * sends a signed-out visitor to sign-in, and its matcher must list the same
 * paths (test/nav.test.ts checks both against the (app) folder).
 */
export const SIGNED_IN_PATHS: readonly string[] = ["/home", "/teams", "/games"];

/** The phone's page after signing in: the laptop email, Copy link, a reminder (Jed, Dec 2). */
export const CONTINUE_ON_LAPTOP_PATH = "/continue-on-laptop";

/** "Use Chrome or Edge", which Firefox and other laptop browsers see instead of sign-in and the app. */
export const USE_CHROME_PATH = "/use-chrome";

export function needsSignIn(pathname: string): boolean {
  return pathname === CONTINUE_ON_LAPTOP_PATH || SIGNED_IN_PATHS.some((p) => pathname === p || pathname.startsWith(`${p}/`));
}

/** Pages a laptop browser we don't support can't open: sign-in and everything signed in (Jed, Dec 2). */
export function needsSupportedBrowser(pathname: string): boolean {
  return pathname === SIGN_IN_PATH || needsSignIn(pathname);
}

/**
 * Where to go after signing in: the page the person was on, if it is a page
 * of this site, else Home. Refuses anything that could leave the site
 * ("//evil.example", "/\\evil.example", "https://…") and the Sign-In screen itself.
 */
export function safeNext(next: string | null | undefined): string {
  if (!next || next.length > 512) return HOME_PATH;
  if (!next.startsWith("/") || next.startsWith("//") || next.startsWith("/\\")) return HOME_PATH;
  if (/[\u0000-\u001f\\]/.test(next)) return HOME_PATH;
  let url: URL;
  try {
    url = new URL(next, "http://statcast.invalid");
  } catch {
    return HOME_PATH;
  }
  if (url.host !== "statcast.invalid" || url.pathname === SIGN_IN_PATH) return HOME_PATH;
  return `${url.pathname}${url.search}`;
}

/** The Sign-In screen's address that brings the person back to `next` afterwards. */
export function signInHref(next: string): string {
  const back = safeNext(next);
  return back === HOME_PATH ? SIGN_IN_PATH : `${SIGN_IN_PATH}?next=${encodeURIComponent(back)}`;
}
