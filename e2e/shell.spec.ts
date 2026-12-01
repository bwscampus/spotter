import { expect, test, type Page } from "@playwright/test";
import { sideScroll, smallText } from "./helpers";

// The app shell (SPEC, Home Screen header and Bottom Bar). Jed, Dec 1: the
// header is always there unless you are signed out or in a live game; until
// sign-in exists everyone sees it on every page but the landing page.

const TABS = ["Home", "Teams", "Games"];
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
  await expect(header.getByRole("link", { name: "Create game" })).toBeVisible();
  await expect(header.getByRole("button", { name: "Your account" })).toHaveText("JS");
}

async function expectBottomBar(page: Page) {
  const footer = page.getByRole("contentinfo");
  await expect(footer.getByRole("link", { name: "StatCast", exact: true })).toHaveAttribute("href", "/home");
  const site = footer.getByRole("navigation", { name: "Site" });
  for (const name of FOOTER) await expect(site.getByRole("link", { name, exact: true })).toBeVisible();
  await expect(footer.getByText("StatCast 2026", { exact: true })).toBeVisible();
  // The social links' spot is kept, empty, until Jed sends them.
  await expect(footer.locator('[data-slot="social"]')).toBeAttached();
  // All on one line.
  expect((await footer.locator("> div").boundingBox())!.height).toBeLessThanOrEqual(80);
}

for (const [page_, current] of [
  ["/home", "Home"],
  ["/teams", "Teams"],
  ["/games", "Games"],
  ["/privacy", null],
  ["/terms", null],
  ["/contact", null],
  ["/about", null],
] as const) {
  test(`${page_} has the header (${current ?? "no tab"} underlined), its title and the bottom bar`, async ({ page }) => {
    const response = await page.goto(page_);
    expect(response?.status()).toBe(200);
    await expectHeader(page, current);
    const title = page_.slice(1, 2).toUpperCase() + page_.slice(2);
    await expect(page.getByRole("heading", { level: 1, name: title })).toBeVisible();
    await expect(page.getByText("Coming soon.")).toBeVisible();
    await expect(page).toHaveTitle(`${title} · StatCast`);
    await expectBottomBar(page);
  });
}

test("the landing page has the bottom bar and no header", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("banner")).toHaveCount(0);
  await expectBottomBar(page);
});

test("only the current tab has a visible underline", async ({ page }) => {
  await page.goto("/teams");
  const nav = page.getByRole("banner").getByRole("navigation", { name: "Main" });
  const border = (name: string) => nav.getByRole("link", { name, exact: true }).evaluate((el) => getComputedStyle(el).borderBottomColor);
  expect(await border("Teams")).not.toBe("rgba(0, 0, 0, 0)");
  expect(await border("Home")).toBe("rgba(0, 0, 0, 0)");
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
  await expect(page).toHaveURL(/\/games$/);
  for (const name of FOOTER) {
    await page.getByRole("contentinfo").getByRole("link", { name, exact: true }).click();
    await expect(page.getByRole("heading", { level: 1, name })).toBeVisible();
  }
  await header.getByRole("link", { name: "StatCast", exact: true }).click();
  await expect(page).toHaveURL(/\/home$/);
});

test("the profile button opens nothing yet", async ({ page }) => {
  await page.goto("/home");
  await page.getByRole("button", { name: "Your account" }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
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
