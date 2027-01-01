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

test("the sample Home uses the system: a live game first, then the next games, then the welcome", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/dev/styleguide/home");
  const games = page.getByRole("region", { name: "Your next games" });
  await expect(games.getByRole("link", { name: "Linden Grove Lions at Harbor Point Mariners", exact: true })).toBeVisible();
  await expect(page.getByRole("heading", { level: 1, name: "Home" })).toBeAttached();
  const welcome = page.getByText(/Dana[.?]$/);
  await expect(welcome).toBeVisible();
  const line = await welcome.innerText();
  const order = await page.evaluate((w) => ["Live now", "Your next games", w].map((t) => document.body.innerText.indexOf(t)), line);
  expect(order[0]).toBeGreaterThanOrEqual(0);
  expect(order[0]).toBeLessThan(order[1]);
  expect(order[1]).toBeLessThan(order[2]);
  await expect(page.getByText("Your activity")).toHaveCount(0);

  // Start game is the filled one on the game's own day only (Jed, Dec 30).
  const later = games.getByRole("listitem").filter({ hasText: "St. Brendan Friars" });
  for (const name of ["Start game", "Test board", "Invite"]) await expect(later.getByRole("link", { name })).not.toHaveClass(/bg-azure/);
  // Any other day, it asks before it starts anything.
  await later.getByRole("link", { name: "Start game" }).click();
  await expect(later.getByText(/Start it now\?$/)).toBeVisible();
  await later.getByRole("button", { name: "Not now" }).click();
  await expect(later.getByRole("button", { name: "Start it now" })).toHaveCount(0);

  expect(await smallText(page)).toEqual([]);
  expect(await sideScroll(page)).toBeLessThanOrEqual(0);
});

test('the sample Games marks a passed game "Passed" and leaves upcoming ones alone (Jed, Dec 3)', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto("/dev/styleguide/games");
  const row = (name: string) => page.getByRole("row").filter({ has: page.getByRole("link", { name, exact: true }) });
  await expect(row("Harbor Point Mariners at Coastline Prep Mariners").getByText("Passed", { exact: true })).toBeVisible();
  await expect(row("Linden Grove Lions at Harbor Point Mariners").getByText("Passed", { exact: true })).toHaveCount(0);
  await expect(page.getByText("Passed", { exact: true })).toHaveCount(1);
  expect(await smallText(page)).toEqual([]);
});

test("the header sits at the top of the page and scrolls away with it (Jed, Dec 1)", async ({ page }) => {
  await page.goto("/dev/styleguide");
  const header = page.getByRole("banner");
  expect((await header.boundingBox())!.y).toBeGreaterThanOrEqual(0);
  await page.evaluate(() => window.scrollTo(0, 800));
  await expect.poll(async () => (await header.boundingBox())!.y + (await header.boundingBox())!.height).toBeLessThan(0);
});

for (const [width, height] of [
  [1280, 800],
  [1440, 900],
]) {
  test(`the practice board keeps its stats, with tiles open too, at ${width}x${height} (Jed, Dec 7)`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await page.goto("/dev/styleguide/practice?state=one");
    const tile = (id: string) => page.locator(`[data-player="${id}"]`);
    const board = page.getByRole("main", { name: "Practice board" });
    await expect(tile("falcons-0")).toHaveAttribute("data-open", "");
    // One open: its stats, and the other boxes', are inside their boxes.
    for (const id of ["comets-3", "falcons-11"])
      await expect(tile(id).locator("[data-face=rest]").getByText("PPG", { exact: true })).toBeInViewport({ ratio: 1 });
    await expect(board.getByText("nwah-CHOO-koo")).toHaveCount(0);
    // Three open on one team, the most there can be: each still shows its first stats, where every one was blank before.
    for (const id of ["comets-3", "comets-13", "comets-1"]) await tile(id).locator("[data-face=rest]").dispatchEvent("click");
    for (const id of ["comets-3", "comets-13", "comets-1"]) {
      await expect(tile(id).locator("[data-face=open]").getByText("PTS", { exact: true })).toBeInViewport({ ratio: 1 });
    }
  });
}
