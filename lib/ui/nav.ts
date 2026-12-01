// =============================================================================
// The header's four links and which one is current (docs/legacy/UI_STYLE.md, A1).
//
// One header on every screen but the live one, with the same items in the same
// places. Which link is current is the only thing that changes, and it is
// worked out here from the path alone, so it can be tested without a browser.
// =============================================================================

export type NavKey = "home" | "new-game" | "teams" | "past-games";

/** The signed-in dashboard. "/" is the public landing page. */
export const HOME_PATH = "/home";

/** Always all four, always in this order. */
export const NAV_LINKS: ReadonlyArray<{ key: NavKey; label: string; href: string }> = [
  { key: "home", label: "Home", href: HOME_PATH },
  { key: "new-game", label: "New game", href: "/games/new" },
  { key: "teams", label: "Teams", href: "/teams" },
  { key: "past-games", label: "Past games", href: "/games" },
];

/** The header's Help link. A public page, so it works signed out too. */
export const HELP_HREF = "/contact";

/** Where the signed-in email in the header goes. */
export const SETTINGS_HREF = "/settings";

/** How the chrome above a page looks for a path. */
export interface Place {
  /** False only on the live screen, which keeps its own bar. */
  header: boolean;
  current: NavKey | null;
}

/**
 * Pages already rebuilt in the new look (docs/BUILD_PROGRESS.md). Each draws
 * its own header (components/layout), so the old one stays away. Every build
 * phase adds its routes here until the old header is deleted.
 */
const NEW_LOOK_PATHS = [
  "/dev",
  "/setup",
  "/use-chrome",
  "/how-it-works",
  "/demo",
  "/contact",
  "/privacy",
  "/terms",
  // The sign-in screens (build phase 4), and the two pages emailed links land on.
  "/sign-in",
  "/sign-up",
  "/forgot-password",
  "/check-email",
  "/reset-password",
  "/auth/verify",
  // Signed-in Home (build phase 6).
  "/home",
];

/** The live board and the mic check, which sit under a game's own address. */
const NEW_LOOK_GAME_PAGE = /^\/games\/[^/]+\/(live|mic-check)$/;
/** The teams list and a team's own page (build phase 7a). Adding a team and uploading are still the old editor until 7b. */
const NEW_LOOK_TEAM_PAGE = /^\/teams(\/[0-9a-f-]{36})?$/i;

function under(path: string, base: string): boolean {
  return path === base || path.startsWith(`${base}/`);
}

export function placeFor(pathname: string | null): Place {
  const path = (pathname || "/").replace(/\/+$/, "") || "/";
  const place = (current: NavKey | null): Place => ({ header: true, current });
  const none: Place = { header: false, current: null };
  if (under(path, "/live")) return none;
  // The public home page is the new website's too (build phase 3).
  if (path === "/" || NEW_LOOK_PATHS.some((base) => under(path, base)) || NEW_LOOK_GAME_PAGE.test(path) || NEW_LOOK_TEAM_PAGE.test(path)) return none;
  if (path === HOME_PATH) return place("home");
  // Setup, its Names page, the sound check, and anything else that is part of starting a game.
  if (["/games/new", "/games/sound-check", "/games/details"].some((base) => under(path, base))) return place("new-game");
  if (under(path, "/games")) return place("past-games");
  if (under(path, "/teams")) return place("teams");
  return place(null);
}
