import { expect, test, type Page } from "@playwright/test";
import { NO_DATABASE, hasDatabase, sideScroll, signIn, smallText } from "./helpers";

// The app shell (SPEC, Home Screen header and Bottom Bar). Jed, Dec 1: the
// header is always there unless you are signed out or in a live game. Signed-in
// pages need an account (e2e/signIn.spec.ts covers the gate), so these sign in first.

const TABS = ["Home", "Teams", "Games", "Boards"];
const FOOTER = ["Privacy", "Terms", "Contact", "About"];

async function expectHeader(page: Page, current: string | null) {
  const header = page.getByRole("banner");
  await expect(header.getByRole("link", { name: "StatCast", exact: true })).toHaveAttribute("href", "/home");
  const nav = header.getByRole("navigation", { name: "Main" });
  for (const tab of TABS) {
    const link = nav.getByRole("link", { name: tab, exact: true });
    if (tab === current) await expect(link).toHaveAttribute("aria-current", "page");
    else await expect(link).not.toHaveAttribute("aria-current");
  }
  // One Create game on every page: Games with no games yet has its own large one (Jed, Dec 30).
  await expect(page.getByRole("link", { name: "Create game" })).toHaveCount(1);
  await expect((current === "Games" ? page.getByRole("main") : header).getByRole("link", { name: "Create game" })).toBeVisible();
  await expect(header.getByRole("button", { name: "Your account" })).toHaveText("S");
}

/** `home`: where the name leads, Home for someone signed in and the front page for a visitor (Jed, Dec 30). */
async function expectBottomBar(page: Page, home = "/home") {
  const footer = page.getByRole("contentinfo");
  await expect(footer.getByRole("link", { name: "StatCast", exact: true })).toHaveAttribute("href", home);
  const site = footer.getByRole("navigation", { name: "Site" });
  for (const name of FOOTER) await expect(site.getByRole("link", { name, exact: true })).toBeVisible();
  await expect(footer.getByText("StatCast 2026", { exact: true })).toBeVisible();
  // The social links' spot holds Instagram (Jed, Dec 11), opening in a new tab.
  const instagram = footer.locator('[data-slot="social"]').getByRole("link", { name: "Instagram" });
  await expect(instagram).toHaveAttribute("href", "https://www.instagram.com/stat_cast/");
  await expect(instagram).toHaveAttribute("target", "_blank");
  // One line, 45px tall with its border: 9/13 of the first version's 65 (Jed, Dec 2).
  expect(Math.round((await footer.boundingBox())!.height)).toBe(45);
}

test.describe("signed in", () => {
  test.beforeEach(async ({ page }) => {
    test.skip(!hasDatabase(), NO_DATABASE);
    await signIn(page, `shell-${Date.now()}-${Math.floor(Math.random() * 1e6)}@example.com`);
  });

  for (const [path, current] of [
    ["/home", "Home"],
    ["/teams", "Teams"],
    ["/games", "Games"],
    ["/privacy", null],
    ["/terms", null],
    ["/contact", null],
    ["/about", null],
  ] as const) {
    test(`${path} has the header (${current ?? "no tab"} underlined), its title and the bottom bar`, async ({ page }) => {
      const response = await page.goto(path);
      expect(response?.status()).toBe(200);
      await expectHeader(page, current);
      const title = path.slice(1, 2).toUpperCase() + path.slice(2);
      // About's heading names the product (Dec 6); its tab title is "About".
      await expect(page.getByRole("heading", { level: 1, name: path === "/about" ? "About StatCast" : title })).toBeVisible();
      await expect(page.getByText("Coming soon.")).toHaveCount(0);
      await expect(page).toHaveTitle(`${title} · StatCast`);
      await expectBottomBar(page);
    });
  }

  test("only the current tab has a visible underline", async ({ page }) => {
    await page.goto("/teams");
    const nav = page.getByRole("banner").getByRole("navigation", { name: "Main" });
    // toHaveCSS waits: the page can swap the links out as it loads, and a link that's gone has no color at all.
    const link = (name: string) => nav.getByRole("link", { name, exact: true });
    await expect(link("Home")).toHaveCSS("border-bottom-color", "rgba(0, 0, 0, 0)");
    await expect(link("Teams")).toHaveCSS("border-bottom-color", /^(?!rgba\(0, 0, 0, 0\)$).+/);
  });

  test("clicking through: tabs, Create game, the name and the bottom bar's links", async ({ page }) => {
    await page.goto("/home");
    const header = page.getByRole("banner");
    for (const tab of ["Teams", "Games", "Home"]) {
      await header.getByRole("link", { name: tab, exact: true }).click();
      await expect(page.getByRole("heading", { level: 1, name: tab })).toBeVisible();
      await expect(header.getByRole("link", { name: tab, exact: true })).toHaveAttribute("aria-current", "page");
    }
    await header.getByRole("link", { name: "Create game" }).click();
    await expect(page).toHaveURL(/\/games\/new$/);
    await expect(page.getByRole("heading", { level: 1, name: "Create game" })).toBeVisible();
    for (const name of FOOTER) {
      await page.getByRole("contentinfo").getByRole("link", { name, exact: true }).click();
      await expect(page.getByRole("heading", { level: 1, name })).toBeVisible();
    }
    await page.getByRole("banner").getByRole("link", { name: "StatCast", exact: true }).click();
    await expect(page).toHaveURL(/\/home$/);
  });

  for (const [width, height] of [
    [1280, 800],
    [1440, 900],
  ] as const) {
    test(`no text under 18px and no side scroll at ${width}x${height}`, async ({ page }) => {
      await page.setViewportSize({ width, height });
      for (const path of ["/home", "/privacy", "/"]) {
        await page.goto(path);
        expect(await smallText(page), path).toEqual([]);
        expect(await sideScroll(page), path).toBeLessThanOrEqual(0);
      }
    });
  }
});

test("the landing page has the bottom bar and no header", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("banner")).toHaveCount(0);
  await expectBottomBar(page, "/");
});

test("an address with nothing behind it says so, with a way back (Jed, Dec 30)", async ({ page }) => {
  const response = await page.goto("/no-such-page");
  expect(response?.status()).toBe(404);
  await expect(page.getByRole("heading", { level: 1, name: "Page not found" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Home", exact: true })).toHaveAttribute("href", "/");
});
