// =============================================================================
// Where the app's links go, in one place: the header tabs, the Create game
// button, and the bottom bar's links (SPEC, Home Screen and Bottom Bar).
// =============================================================================

export type NavLink = { label: string; href: string };

/** Signed-in Home. The landing page will own `/`. */
/** The landing page: where the name goes for a visitor. */
export const FRONT_PATH = "/";
export const HOME_PATH = "/home";

/** Your boards (SPEC; Jed, Dec 7). `?back=` is the page to go back to. */
export const MY_BOARD_PATH = "/my-board";
/** The same page, straight to its upload box. */
export const UPLOAD_BOARD_PATH = `${MY_BOARD_PATH}?upload=1`;

/** The header's four tabs, in order. Boards is one press from anywhere (Jed, Dec 30: it took four). */
export const APP_TABS: readonly NavLink[] = [
  { label: "Home", href: HOME_PATH },
  { label: "Teams", href: "/teams" },
  { label: "Games", href: "/games" },
  { label: "Boards", href: MY_BOARD_PATH },
];

/** Teams with its drop box open: Home's "Add a team" (Jed, Dec 30: one name for it everywhere). */
export const ADD_TEAM_PATH = "/teams?create=team";

/** The Create Game screen (SPEC, Create Game; Dec 2). Under Games, so the Games tab is the one underlined. */
export const CREATE_GAME_PATH = "/games/new";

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
export const SIGNED_IN_PATHS: readonly string[] = ["/home", "/teams", "/games", "/my-board"];

/** The Games tab. */
export const GAMES_PATH = "/games";

/** The phone's page after signing in: the laptop email, Copy link, a reminder (Jed, Dec 2). */
export const CONTINUE_ON_LAPTOP_PATH = "/continue-on-laptop";
/** Home's "Send to my laptop" on a phone (Jed, Dec 30): the same page, asking for a fresh email. */
export const SEND_TO_LAPTOP_PATH = `${CONTINUE_ON_LAPTOP_PATH}?again=1`;
/** That page for `next`, without asking for another email. */
export const continueOnLaptopHref = (next: string) => `${CONTINUE_ON_LAPTOP_PATH}?next=${encodeURIComponent(next)}`;

/**
 * Onboarding screen 1 (SPEC, User Onboarding): name, sports, kind of
 * announcing. proxy.ts sends a laptop here before any signed-in page until the
 * account has answered or skipped it, then on to `next`.
 */
export const WELCOME_PATH = "/welcome";

/** Onboarding screen 2 (SPEC, User Onboarding): how they heard about us. After screen 1's Continue, until answered or skipped. */
export const HOW_HEARD_PATH = "/welcome/how-heard";

/**
 * Onboarding screen 3 (SPEC, User Onboarding): upload the first roster and see
 * its board. Until a team is made or its own Not now is pressed (Jed, Dec 1:
 * screen 1's Not now doesn't skip it).
 */
export const ROSTER_PATH = "/welcome/roster";

/**
 * The practice step (Jed, Dec 6), before screen 3: say three names on a
 * made-up board with the real mic. Skip is always there.
 */
export const PRACTICE_PATH = "/welcome/practice";

/** The onboarding screen an account still has to see: "about", "how-heard", "practice", then "roster". */
export type WelcomeStep = "about" | "how-heard" | "practice" | "roster";

/** Each onboarding screen's address. */
export const WELCOME_PATHS: Record<WelcomeStep, string> = { about: WELCOME_PATH, "how-heard": HOW_HEARD_PATH, practice: PRACTICE_PATH, roster: ROSTER_PATH };

/** Whether a path is one of the onboarding screens. */
export function isWelcomePath(pathname: string): boolean {
  return Object.values(WELCOME_PATHS).includes(pathname);
}

/**
 * Booth-partner invites live under here (SPEC, Booth Partner Invite). A
 * partner on their way to one sees the name-only Welcome and skips the rest
 * of onboarding.
 */
export const INVITE_PATH_PREFIX = "/join/";

/** The card-code tracker (Jed, Dec 7): a 404 for everyone but the admins in ADMIN_EMAILS (proxy.ts). */
export const ADMIN_CODES_PATH = "/admin/codes";

/** "Use Chrome or Edge", which Firefox and other laptop browsers see instead of sign-in and the app. */
export const USE_CHROME_PATH = "/use-chrome";

/** What a signed-in page shows while the database can't say who is asking (proxy.ts). */
export const CANT_CHECK_PATH = "/cant-check";

export function needsSignIn(pathname: string): boolean {
  return pathname === CONTINUE_ON_LAPTOP_PATH || isWelcomePath(pathname) || SIGNED_IN_PATHS.some((p) => pathname === p || pathname.startsWith(`${p}/`));
}

/** Pages a laptop browser we don't support can't open: sign-in, everything signed in (Jed, Dec 2), and a partner's invite, which signs in too. */
export function needsSupportedBrowser(pathname: string): boolean {
  return pathname === SIGN_IN_PATH || pathname === "/join" || pathname.startsWith(INVITE_PATH_PREFIX) || needsSignIn(pathname);
}

/**
 * Where to go after signing in: the page the person was on, if it is a page
 * of this site, else Home. Refuses anything that could leave the site
 * ("//evil.example", "/\\evil.example", "https://…"), the Sign-In screen and
 * the onboarding screens, so none can send someone back to itself.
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
  if (url.host !== "statcast.invalid" || url.pathname === SIGN_IN_PATH || url.pathname === WELCOME_PATH || url.pathname.startsWith(`${WELCOME_PATH}/`))
    return HOME_PATH;
  return `${url.pathname}${url.search}`;
}

/** The Sign-In screen's address that brings the person back to `next` afterwards. */
export function signInHref(next: string): string {
  const back = safeNext(next);
  return back === HOME_PATH ? SIGN_IN_PATH : `${SIGN_IN_PATH}?next=${encodeURIComponent(back)}`;
}

/** An onboarding screen's address (screen 1 unless `step` says otherwise) that goes on to `next` afterwards. */
export function welcomeHref(next: string, step: WelcomeStep = "about"): string {
  const path = WELCOME_PATHS[step];
  const back = safeNext(next);
  return back === HOME_PATH ? path : `${path}?next=${encodeURIComponent(back)}`;
}

/** Whether `next` (already made safe) is a booth-partner invite. */
export function isInviteNext(next: string): boolean {
  return next.startsWith(INVITE_PATH_PREFIX);
}
