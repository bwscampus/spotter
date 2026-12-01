import { existsSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { APP_TABS, CREATE_GAME_PATH, FOOTER_LINKS, HOME_PATH, currentTab } from "@/lib/nav";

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
