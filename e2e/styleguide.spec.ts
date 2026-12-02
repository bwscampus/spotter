import { expect, test } from "@playwright/test";
import { sideScroll, smallText } from "./helpers";

// The design system as a browser sees it: /dev/styleguide and its sample Home.

for (const [width, height] of [
  [1280, 800],
  [1440, 900],
] as const) {
  test(`the styleguide shows every section, no text under 18px and no side scroll at ${width}x${height}`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await page.goto("/dev/styleguide");
    await expect(page.getByRole("heading", { level: 1, name: "Styleguide" })).toBeVisible();
    for (const title of [
      "Colours",
      "Type",
      "Space and corners",
      "Glass",
      "Motion",
      "Buttons",
      "Waiting",
      "Choice pills",
      "Inputs and search",
      "Switches and tabs",
      "Rows",
      "The only boxes",
      "Graphs and warnings",
    ]) {
      await expect(page.getByRole("heading", { level: 2, name: title, exact: true })).toBeVisible();
    }
    expect(await smallText(page)).toEqual([]);
    expect(await sideScroll(page)).toBeLessThanOrEqual(0);
  });
}

test("Night booth is dimmer and warmer, and keeps dark text on a light page", async ({ page }) => {
  await page.goto("/dev/styleguide");
  const colours = () =>
    page.evaluate(() => ({
      mode: document.documentElement.dataset.mode ?? "light",
      page: getComputedStyle(document.body).backgroundColor,
      ink: getComputedStyle(document.querySelector("h1")!).color,
    }));
  expect(await colours()).toEqual({ mode: "light", page: "rgb(245, 247, 250)", ink: "rgb(14, 17, 22)" });
  await page.getByRole("button", { name: "Night booth" }).click();
  expect(await colours()).toEqual({ mode: "night", page: "rgb(230, 222, 209)", ink: "rgb(29, 25, 18)" });
});

test("the stale warning says its days on focus, and Escape hides it", async ({ page }) => {
  await page.goto("/dev/styleguide");
  const warning = page.getByRole("button", { name: "12 days. May not be up-to-date." });
  const tip = page.locator('[role="tooltip"]', { hasText: "12 days. May not be up-to-date." });
  await warning.focus();
  await expect(tip).toHaveCSS("opacity", "1");
  await page.keyboard.press("Escape");
  await expect(tip).toHaveCSS("opacity", "0");
});

test("inputs and search are lines, not boxes", async ({ page }) => {
  await page.goto("/dev/styleguide");
  for (const field of [page.getByLabel("Your name", { exact: true }), page.getByRole("searchbox", { name: "Search teams" })]) {
    const borders = await field.evaluate((el) => {
      const s = getComputedStyle(el);
      return [s.borderTopWidth, s.borderRightWidth, s.borderBottomWidth, s.borderLeftWidth, s.backgroundColor];
    });
    expect(borders).toEqual(["0px", "0px", "1px", "0px", "rgba(0, 0, 0, 0)"]);
  }
});

test("the sample Home uses the system: the next game first, then the welcome, then the activity", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/dev/styleguide/home");
  const game = page.getByRole("region", { name: "Your next game" });
  await expect(game.getByRole("heading", { name: "Harbor Point Mariners vs. Linden Grove Lions" })).toBeVisible();
  await expect(page.getByRole("heading", { level: 1, name: "Home" })).toBeAttached();
  await expect(page.getByRole("heading", { level: 2, name: "Welcome back, Dana." })).toBeVisible();
  const order = await page.evaluate(() => ["Your next game", "Welcome back", "Your activity"].map((t) => document.body.innerText.indexOf(t)));
  expect(order[0]).toBeLessThan(order[1]);
  expect(order[1]).toBeLessThan(order[2]);

  // One filled button in the game panel: Start game.
  await expect(game.getByRole("button", { name: "Start game" })).toHaveClass(/bg-azure/);
  for (const name of ["Mic check", "Test board", "Invite"]) await expect(game.getByRole("button", { name })).not.toHaveClass(/bg-azure/);

  await page.getByRole("button", { name: "6m" }).click();
  await expect(page.getByRole("button", { name: "6m" })).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("switch", { name: "Reminder emails" }).click();
  await expect(page.getByRole("switch", { name: "Reminder emails" })).toHaveAttribute("aria-checked", "false");

  expect(await smallText(page)).toEqual([]);
  expect(await sideScroll(page)).toBeLessThanOrEqual(0);
});

test("the header sits at the top of the page and scrolls away with it (Jed, Dec 1)", async ({ page }) => {
  await page.goto("/dev/styleguide");
  const header = page.getByRole("banner");
  expect((await header.boundingBox())!.y).toBeGreaterThanOrEqual(0);
  await page.evaluate(() => window.scrollTo(0, 800));
  await expect.poll(async () => (await header.boundingBox())!.y + (await header.boundingBox())!.height).toBeLessThan(0);
});
