import { expect, test, type Page } from "@playwright/test";
import { cutWords } from "./helpers";

// Jed, Dec 30: "nothing cuts words off. We have a big problem with this. Just
// add other rows and let tiles wrap." Every board, with the longest names a
// roster is likely to have, at the smallest laptop size: no word is ever partly
// shown. A whole item may be left out of a short box; it's on the open tile.

const closeMicScreen = (page: Page) => page.evaluate(() => document.querySelector<HTMLElement>('[role=dialog] [aria-label="Close"]')?.click());

/** Opens two players who rest on the board, one near each end. */
const openTwo = (page: Page) =>
  page.evaluate(() => {
    const faces = [...document.querySelectorAll<HTMLElement>("[data-tile]:not([data-off]) [data-face=rest]")].filter((el) => el.getClientRects().length);
    faces[2]?.click();
    faces.at(-3)?.click();
  });

async function expectWhole(page: Page, path: string) {
  await page.goto(path);
  await page.locator("[data-live-board] [data-tile]").first().waitFor();
  await page.evaluate(() => document.fonts.ready);
  await closeMicScreen(page);
  await expect.poll(() => cutWords(page, "[data-live-board]"), { message: `${path}, nobody open` }).toEqual([]);
  await openTwo(page);
  await expect.poll(() => cutWords(page, "[data-live-board]"), { message: `${path}, two open` }).toEqual([]);
}

test.use({ viewport: { width: 1280, height: 800 } });

for (const sport of ["basketball", "baseball", "football", "volleyball", "ice_hockey"])
  test(`the built-in ${sport} board cuts no word off`, async ({ page }) => {
    test.setTimeout(60_000);
    for (const view of ["boxes", "rows"]) await expectWhole(page, `/dev/styleguide/prep-board?sport=${sport}&view=${view}&names=long`);
  });

test("a sport with no board of its own cuts no word off", async ({ page }) => {
  await expectWhole(page, "/dev/styleguide/prep-board?sport=basketball&rows=1&names=long");
});

test("a board uploaded in the older format cuts no word off", async ({ page }) => {
  await expectWhole(page, "/dev/styleguide/sheet-board");
});

for (const [sport, types] of Object.entries({
  football: ["fb1", "fb2", "fb3", "fb4", "fb5"],
  basketball: ["bb0", "bb1", "bb2", "bb3", "bb4", "bb5", "bb6"],
  "baseball and hockey": ["bs1", "bs2", "bs3", "hk1", "hk2", "hk3"],
  volleyball: ["vb1", "vb2", "vb3"],
}))
  test(`the uploaded ${sport} boards cut no word off`, async ({ page }) => {
    test.setTimeout(120_000);
    for (const type of types) await expectWhole(page, `/dev/styleguide/upload-board?type=${type}&names=long`);
  });

test("a heading that wraps once the uploaded board is drawn smaller still shows every line", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.goto("/dev/styleguide/upload-board?type=fb1&names=long");
  await page.locator("[data-live-board] [data-tile]").first().waitFor();
  await page.evaluate(() => document.fonts.ready);
  await closeMicScreen(page);
  await openTwo(page);
  await expect(page.locator("[data-layer]").first()).toHaveAttribute("style", /zoom/);
  const missing = () => page.locator(".yb-team:visible").evaluateAll((bars) => bars.map((bar) => Math.max(0, bar.scrollHeight - bar.clientHeight - 1)));
  expect(await missing()).toEqual([0, 0]);
  // Safari's letters don't shrink quite as much as the boxes do. Wider letters after everything was measured are the same thing.
  await page.addStyleTag({ content: ".yb-team h2 { letter-spacing: 4px }" });
  expect(Math.max(...(await missing()))).toBeGreaterThan(5);
  await page.setViewportSize({ width: 1280, height: 716 });
  await expect.poll(missing).toEqual([0, 0]);
});
