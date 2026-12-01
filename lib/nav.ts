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
