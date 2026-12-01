import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

// docs/legacy/UI_STYLE.md, A1: one header, identical on every screen. The same items,
// in the same order, whichever link is current, signed in or signed out. It
// takes no children, so no page can add to it.

let pathname = "/home";
vi.mock("next/navigation", () => ({ usePathname: () => pathname }));

const { SiteHeader } = await import("@/components/SiteHeader");
const { SiteChrome } = await import("@/components/SiteChrome");
const { NAV_LINKS, placeFor } = await import("@/lib/ui/nav");

const EMAIL = "announcer@example.com";

/** The header's items, left to right, as their text: the wordmark, the four links, Help, the email, Sign out. */
function items(html: string): string[] {
  const nav = /<nav[^>]*>([\s\S]*)<\/nav>/.exec(html)?.[1] ?? "";
  return [...nav.matchAll(/<(a|span|button)\b[^>]*>([^<]+)</g)].map((match) => match[2]);
}

const header = (current: Parameters<typeof SiteHeader>[0]["current"], email: string | null) =>
  renderToStaticMarkup(createElement(SiteHeader, { current, email }));

describe("the header", () => {
  const order = ["STATCAST", "Home", "New game", "Teams", "Past games", "Help", EMAIL, "Sign out"];

  it("has the same items in the same order whichever link is current, or none", () => {
    for (const current of [...NAV_LINKS.map((link) => link.key), null]) {
      expect(items(header(current, EMAIL))).toEqual(order);
    }
  });

  it("marks exactly one link current, the right one, and none on a page that is none of them", () => {
    for (const link of NAV_LINKS) {
      const html = header(link.key, EMAIL);
      const current = [...html.matchAll(/<a[^>]*aria-current="page"[^>]*>([^<]+)</g)].map((match) => match[1]);
      expect(current).toEqual([link.label]);
    }
    expect(header(null, EMAIL)).not.toContain("aria-current");
  });

  it("gives every link the same weight and a 2px border either way, so being current moves nothing", () => {
    const html = header("teams", EMAIL);
    const links = [...html.matchAll(/<a\b[^>]*>/g)].map((match) => match[0]).filter((tag) => tag.includes("border-y-2"));
    expect(links).toHaveLength(4);
    for (const tag of links) expect(tag).toContain("font-medium");
  });

  it("signed out: the same items in the same places, the links not clickable but Help, the account items hidden but still taking their space", () => {
    const html = header(null, null);
    // Same positions: the email's slot is there, empty of anyone's address.
    expect(items(html)).toEqual(["STATCAST", "Home", "New game", "Teams", "Past games", "Help", "Signed in", "Sign out"]);
    // Help is a public page, the way to a person when signing in fails.
    expect([...html.matchAll(/<a\b[^>]*href="([^"]+)"/g)].map((match) => match[1])).toEqual(["/contact"]);
    expect(html).not.toContain("aria-current");
    expect(html).toMatch(/data-header="email"[^>]*style="visibility:hidden"/);
    expect(html).toMatch(/data-header="signout"[^>]*style="visibility:hidden"/);
    expect(html).not.toContain(EMAIL);
  });

  it("signed in: the account items show, the email opens Settings, Help opens Contact, and Sign out still posts to /auth/signout", () => {
    const html = header("home", EMAIL);
    expect(html).not.toContain("visibility:hidden");
    expect(html).toMatch(new RegExp(`<a[^>]*href="/settings"[^>]*>${EMAIL}<`));
    expect(html).toMatch(/<a[^>]*href="\/contact"[^>]*>Help</);
    expect(html).toMatch(/<a[^>]*href="\/home"[^>]*>STATCAST</);
    const form = /<form\b[^>]*>/.exec(html)?.[0] ?? "";
    expect(form).toContain('method="post"');
    expect(form).toContain('action="/auth/signout"');
  });
});

describe("the chrome around every page", () => {
  const chrome = (path: string, email: string | null) => {
    pathname = path;
    return renderToStaticMarkup(createElement(SiteChrome, { email }));
  };

  it("is the header and nothing under it for a signed-in account", () => {
    expect(chrome("/teams/new", EMAIL)).toBe(header("teams", EMAIL));
  });

  it("draws nothing on the sign-in screens, which have their own header (build phase 4)", () => {
    for (const path of ["/sign-in", "/sign-up", "/forgot-password", "/check-email", "/reset-password", "/auth/verify"]) {
      expect(chrome(path, null), path).toBe("");
      expect(chrome(path, EMAIL), path).toBe("");
    }
  });

  it("draws nothing on the public website, signed in or not: those pages have their own header (build phase 3)", () => {
    for (const path of ["/", "/how-it-works", "/demo", "/privacy", "/terms", "/contact"]) {
      expect(chrome(path, null), path).toBe("");
      expect(chrome(path, EMAIL), path).toBe("");
    }
  });

  it("is marked, so a new-look page at any address (page not found) can hide it", () => {
    expect(chrome("/teams/new", EMAIL)).toContain('data-old-chrome=""');
    expect(readFileSync("app/globals.css", "utf8")).toMatch(/body:has\(\[data-new-look\]\) \[data-old-chrome\]\s*\{\s*display: none;/);
  });

  it("leaves the live screen's own bar alone: nothing is drawn there", () => {
    expect(chrome("/live", EMAIL)).toBe("");
  });
});

describe("which link is current", () => {
  it("follows the path", () => {
    expect(placeFor("/settings").current).toBeNull();
    expect(placeFor("/games/new").current).toBe("new-game");
    expect(placeFor("/games/new/names").current).toBe("new-game");
    expect(placeFor("/games/sound-check").current).toBe("new-game");
    // The teams list and a team's page are rebuilt (build phase 7a); adding and uploading are still old.
    expect(placeFor("/teams/new").current).toBe("teams");
    expect(placeFor("/teams/new").current).toBe("teams");
    expect(placeFor("/teams/abc/stats").current).toBe("teams");
    expect(placeFor("/teams/abc/cards").current).toBe("teams");
    expect(placeFor("/games").current).toBe("past-games");
    expect(placeFor("/games/").current).toBe("past-games");
  });


  it("has no header on the live screen", () => {
    expect(placeFor("/live").header).toBe(false);
  });

  it("stays off the pages rebuilt in the new look, which draw their own header", () => {
    expect(placeFor("/dev/components").header).toBe(false);
    for (const path of ["/", "/how-it-works", "/demo", "/privacy", "/terms", "/contact"]) expect(placeFor(path).header, path).toBe(false);
    // Signed-in Home is rebuilt too (build phase 6). An old signed-in page keeps the old header.
    expect(placeFor("/home").header).toBe(false);
    expect(placeFor("/teams").header).toBe(false);
    expect(placeFor("/teams/0b5c6f2e-7f2d-4c55-9a59-0d2a4c1e9b11").header).toBe(false);
    expect(placeFor("/teams/0b5c6f2e-7f2d-4c55-9a59-0d2a4c1e9b11/upload").header).toBe(true);
    expect(placeFor("/teams/new").header).toBe(true);
  });
});

describe("no page feeds the header", () => {
  function sources(dir: string): string[] {
    return readdirSync(dir).flatMap((name) => {
      const path = join(dir, name);
      if (statSync(path).isDirectory()) return sources(path);
      return /\.tsx?$/.test(name) ? [path] : [];
    });
  }

  it("is never given children, by any file under app/ or components/", () => {
    const uses: string[] = [];
    for (const file of [...sources("app"), ...sources("components")]) {
      const text = readFileSync(file, "utf8");
      // The new look has a SiteHeader of its own (components/layout/SiteHeader). This rule is
      // about the old one, so only the old file itself and the files that import it are checked.
      const isOldHeader = file === join("components", "SiteHeader.tsx");
      const importsOldHeader = /from "@\/components\/SiteHeader"/.test(text) || (!file.startsWith(join("components", "layout")) && /from "\.{1,2}\/SiteHeader"/.test(text));
      if (!isOldHeader && !importsOldHeader) continue;
      for (const match of text.matchAll(/<SiteHeader\b([^>]*?)(\/?)>/g)) {
        uses.push(file);
        expect(match[2], `${file} opens <SiteHeader> with children`).toBe("/");
        expect(match[1], `${file} passes children to SiteHeader`).not.toMatch(/\bchildren\b/);
      }
      expect(text, `${file} renders SiteHeader through createElement with children`).not.toMatch(/createElement\(\s*SiteHeader\s*,[^)]*,/);
    }
    // The one place it is drawn: the chrome in the root layout.
    expect(uses).toEqual([join("components", "SiteChrome.tsx")]);
  });

  it("takes no children prop at all", () => {
    const text = readFileSync(join("components", "SiteHeader.tsx"), "utf8");
    const signature = /export function SiteHeader\(([\s\S]*?)\)\s*\{/.exec(text)?.[1] ?? "";
    expect(signature).toContain("current");
    expect(signature).toContain("email");
    expect(signature).not.toMatch(/children|ReactNode/);
  });
});
