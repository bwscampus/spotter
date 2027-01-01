import { expect, test, type Page } from "@playwright/test";
import { cutWords, sideScroll } from "./helpers";

// The landing page (Jed's demo, Dec 3): the press box opens it, every board on
// it is the real live board with the made-up practice teams, names are "said"
// and tiles open on their own, and everything holds still when the tab is
// hidden or the visitor asked for reduced motion.

/** Which tiles a board region has open, and which it is about to open. */
async function boardState(page: Page, selector: string): Promise<string> {
  return page.evaluate((sel) => {
    const root = document.querySelector(sel);
    if (!root) return "missing";
    const ids = (attr: string) => [...root.querySelectorAll(`[${attr}]`)].map((el) => (el as HTMLElement).dataset.player).join(",");
    return `open:${ids("data-open")} next:${ids("data-next")}`;
  }, selector);
}

test("the hero says the name and the stats, with sign-in a click away", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => {
    if (message.type() === "error") errors.push(message.text());
  });
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1, name: "Say the name. See the stats." })).toBeVisible({ timeout: 10_000 });
  await expect(page.getByRole("link", { name: "Sign in / Create an account" }).first()).toHaveAttribute("href", "/sign-in");
  await expect(page.getByRole("link", { name: /See a demo/ }).first()).toBeVisible();
  expect(errors).toEqual([]);
});

test("the laptop and the demo show the real board, and a name opens a tile", async ({ page }) => {
  await page.goto("/");
  // The laptop in the booth.
  await expect(page.locator(".lp-screen [data-live-board] [data-tile][data-open]")).toHaveCount(1, { timeout: 10_000 });
  // The demo spot: the practice teams, a tile opening, and the line that named the player.
  await page.locator("#demo").scrollIntoViewIfNeeded();
  const demo = page.locator("#demo [data-live-board]");
  await expect(demo).toContainText("Kettle Creek Comets");
  await expect(demo).toContainText("Ashford Glen Falcons");
  await expect(demo.locator("[data-tile][data-open]")).toHaveCount(1, { timeout: 10_000 });
  const named = await demo.locator("[data-tile][data-open]").getAttribute("data-player");
  const heard = demo.locator("footer mark");
  await expect(heard).toHaveCount(1);
  const last = await heard.textContent();
  await expect(demo.locator(`[data-player="${named}"] [data-face="open"]`)).toContainText(last!.toUpperCase(), { ignoreCase: true });
  // Drawn small, it's still the booth's board: no teammate's numbers are cut to make room for the open tile.
  expect(await cutWords(page, "#demo [data-live-board]")).toEqual([]);
});

test("a hidden tab holds every board still", async ({ page }) => {
  await page.goto("/");
  await page.locator("#demo").scrollIntoViewIfNeeded();
  await expect(page.locator("#demo [data-tile][data-next], #demo [data-tile][data-open]").first()).toBeAttached({ timeout: 10_000 });
  await page.evaluate(() => {
    Object.defineProperty(document, "hidden", { configurable: true, get: () => true });
    document.dispatchEvent(new Event("visibilitychange"));
  });
  const before = await boardState(page, "#demo");
  await page.waitForTimeout(6000);
  expect(await boardState(page, "#demo")).toBe(before);
});

test.describe("with reduced motion", () => {
  test.use({ reducedMotion: "reduce" });

  test("the words show at once and the boards hold one open tile, still", async ({ page }) => {
    await page.goto("/");
    const title = page.getByRole("heading", { level: 1, name: "Say the name. See the stats." });
    await expect(title).toBeVisible();
    expect(await title.evaluate((el) => getComputedStyle(el).opacity)).toBe("1");
    await page.locator("#demo").scrollIntoViewIfNeeded();
    await expect(page.locator("#demo [data-tile][data-open]")).toHaveCount(1);
    const before = await boardState(page, "#demo");
    await page.waitForTimeout(6000);
    expect(await boardState(page, "#demo")).toBe(before);
  });
});

for (const { width, height } of [
  { width: 1440, height: 900 },
  { width: 1280, height: 800 },
  { width: 390, height: 844 },
]) {
  test(`no side scroll at ${width}x${height}`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await page.goto("/");
    await page.waitForTimeout(500);
    expect(await sideScroll(page)).toBeLessThanOrEqual(0);
  });
}

test("on a phone, sign-up goes to the laptop and the demo is close up on a tile", async ({ browser }) => {
  const page = await (await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true })).newPage();
  await page.goto("/");
  await expect(page.getByRole("link", { name: "Send to my laptop" }).first()).toHaveAttribute("href", "/sign-in");
  await expect(page.getByRole("button", { name: "Copy link" }).first()).toBeVisible();
  await page.locator("#demo").scrollIntoViewIfNeeded();
  await expect(page.locator("#demo [data-tile][data-open]")).toHaveCount(1, { timeout: 10_000 });
  // Framed on the open tile: scaled up from the 1280x800 board, not shrunk to fit it.
  const scale = await page.locator("#demo [role=img] > div").evaluate((el) => new DOMMatrix(getComputedStyle(el).transform).a);
  expect(scale).toBeGreaterThan(0.5);
});
