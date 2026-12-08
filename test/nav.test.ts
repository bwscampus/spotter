import { existsSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { config } from "@/proxy";
import {
  APP_TABS,
  CREATE_GAME_PATH,
  FOOTER_LINKS,
  HOME_PATH,
  SIGNED_IN_PATHS,
  SIGN_IN_PATH,
  CONTINUE_ON_LAPTOP_PATH,
  WELCOME_PATH,
  HOW_HEARD_PATH,
  ROSTER_PATH,
  PRACTICE_PATH,
  MY_BOARD_PATH,
  WELCOME_PATHS,
  welcomeHref,
  isInviteNext,
  needsSupportedBrowser,
  currentTab,
  needsSignIn,
  safeNext,
  signInHref,
} from "@/lib/nav";

// The header's tabs and the bottom bar's links (SPEC, Home Screen and Bottom Bar).

/** The page file a path is served from, looking through the route groups under app/. */
function pageFileFor(path: string): string | undefined {
  const groups = readdirSync("app").filter((d) => d.startsWith("("));
  return ["", ...groups.map((g) => `${g}/`)].map((g) => join("app", g + path.slice(1), "page.tsx")).find((f) => existsSync(f));
}

describe("currentTab", () => {
  it("marks the tab a page belongs to, and pages below it", () => {
    expect(currentTab("/home")?.label).toBe("Home");
    expect(currentTab("/teams")?.label).toBe("Teams");
    expect(currentTab("/teams/abc")?.label).toBe("Teams");
    expect(currentTab("/games")?.label).toBe("Games");
  });

  it("marks none on the public pages and the landing page", () => {
    for (const path of ["/", "/privacy", "/terms", "/contact", "/about"]) expect(currentTab(path)).toBeUndefined();
  });

  it("doesn't mistake a path that only starts with a tab's letters", () => {
    expect(currentTab("/homework")).toBeUndefined();
    expect(currentTab("/gamesroom")).toBeUndefined();
  });
});

describe("every link in the header and the bottom bar has a page", () => {
  it.each([...APP_TABS, ...FOOTER_LINKS, { label: "Create game", href: CREATE_GAME_PATH }, { label: "Name", href: HOME_PATH }])(
    "$label ($href)",
    ({ href }) => {
      expect(pageFileFor(href)).toBeDefined();
    },
  );
});

describe("the pages that need sign-in", () => {
  it("are exactly the (app) folder's pages", () => {
    const pages = readdirSync("app/(app)", { withFileTypes: true })
      .filter((d) => d.isDirectory())
      .map((d) => `/${d.name}`)
      .sort();
    expect([...SIGNED_IN_PATHS].sort()).toEqual(pages);
  });

  it("are each in proxy.ts's matcher, with everything below them", () => {
    for (const path of SIGNED_IN_PATHS) {
      expect(config.matcher).toContain(path);
      expect(config.matcher).toContain(`${path}/:path*`);
    }
    expect(config.matcher).toContain(SIGN_IN_PATH);
    expect(config.matcher).toContain(CONTINUE_ON_LAPTOP_PATH);
    expect(config.matcher).toContain(WELCOME_PATH);
    expect(config.matcher).toContain(HOW_HEARD_PATH);
    expect(config.matcher).toContain(ROSTER_PATH);
    expect(config.matcher).toContain(PRACTICE_PATH);
  });

  it("the browser check covers sign-in and every signed-in page, never a public one", () => {
    for (const path of ["/sign-in", "/home", "/teams/x", CONTINUE_ON_LAPTOP_PATH, `/join/${"a".repeat(32)}`]) expect(needsSupportedBrowser(path)).toBe(true);
    for (const path of ["/", "/privacy", "/terms", "/contact", "/about", "/use-chrome"]) expect(needsSupportedBrowser(path)).toBe(false);
  });

  it("cover pages below them, and not the public ones", () => {
    expect(needsSignIn("/teams/abc")).toBe(true);
    for (const path of ["/", "/privacy", "/sign-in", "/homework"]) expect(needsSignIn(path)).toBe(false);
  });
});

describe("safeNext: where sign-in sends you back to", () => {
  it("keeps a page of this site, with its query", () => {
    expect(safeNext("/teams")).toBe("/teams");
    expect(safeNext("/games?sort=date")).toBe("/games?sort=date");
  });

  it.each([
    undefined,
    null,
    "",
    "teams",
    "//evil.example",
    "/\\evil.example",
    "https://evil.example/teams",
    "/\tevil",
    "javascript:alert(1)",
    "/sign-in",
    "/sign-in?next=/teams",
    "/welcome",
    "/welcome?next=/teams",
    "/welcome/how-heard",
    "/welcome/how-heard?next=/teams",
    "/welcome/roster?next=/teams",
    "/welcome/practice",
    `/${"a".repeat(600)}`,
  ])("sends %j to Home instead", (next) => {
    expect(safeNext(next)).toBe(HOME_PATH);
  });

  it("builds the Sign-In address that brings you back", () => {
    expect(signInHref("/teams?x=1")).toBe("/sign-in?next=%2Fteams%3Fx%3D1");
    expect(signInHref(HOME_PATH)).toBe(SIGN_IN_PATH);
    expect(signInHref("//evil.example")).toBe(SIGN_IN_PATH);
  });
});

describe("Welcome (onboarding screen 1)", () => {
  it("needs sign-in", () => {
    expect(needsSignIn(WELCOME_PATH)).toBe(true);
    expect(pageFileFor(WELCOME_PATH)).toBeDefined();
  });

  it("builds the address that goes on to the page asked for", () => {
    expect(welcomeHref("/teams?x=1")).toBe("/welcome?next=%2Fteams%3Fx%3D1");
    expect(welcomeHref(HOME_PATH)).toBe(WELCOME_PATH);
    expect(welcomeHref("//evil.example")).toBe(WELCOME_PATH);
  });

  it("builds screen 3's address the same way", () => {
    expect(needsSignIn(ROSTER_PATH)).toBe(true);
    expect(pageFileFor(ROSTER_PATH)).toBeDefined();
    expect(welcomeHref("/teams", "roster")).toBe("/welcome/roster?next=%2Fteams");
    expect(welcomeHref(HOME_PATH, "roster")).toBe(ROSTER_PATH);
  });

  it("builds screen 2's address the same way", () => {
    expect(needsSignIn(HOW_HEARD_PATH)).toBe(true);
    expect(pageFileFor(HOW_HEARD_PATH)).toBeDefined();
    expect(welcomeHref("/teams", "how-heard")).toBe("/welcome/how-heard?next=%2Fteams");
    expect(welcomeHref(HOME_PATH, "how-heard")).toBe(HOW_HEARD_PATH);
  });

  it("builds the practice step's address the same way (Jed, Dec 6)", () => {
    expect(needsSignIn(PRACTICE_PATH)).toBe(true);
    expect(pageFileFor(PRACTICE_PATH)).toBeDefined();
    expect(welcomeHref("/teams", "practice")).toBe("/welcome/practice?next=%2Fteams");
    expect(welcomeHref(HOME_PATH, "practice")).toBe(PRACTICE_PATH);
  });

  it("goes about, how-heard, practice, then roster", () => {
    expect(Object.keys(WELCOME_PATHS)).toEqual(["about", "how-heard", "practice", "roster"]);
  });

  it("needs sign-in for Upload your own board", () => {
    expect(needsSignIn(MY_BOARD_PATH)).toBe(true);
    expect(pageFileFor(MY_BOARD_PATH)).toBeDefined();
  });

  it("knows a booth-partner invite by its address", () => {
    expect(isInviteNext("/join/ABC234")).toBe(true);
    for (const path of ["/home", "/joined", "/games/join/x"]) expect(isInviteNext(path)).toBe(false);
  });
});
