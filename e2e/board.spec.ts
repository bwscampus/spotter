import { expect, test, type Page } from "@playwright/test";
import { missingForPracticeCall } from "../playwright.config";
import { makeAccount, type TestAccount } from "./session";

// =============================================================================
// The live board, in a real browser, on the practice game (build phase 2):
// two made-up teams, Valley Ridge at Harbor Prep. Boxes are opened by tap
// here, and by the recorded practice call where a test needs a voice.
//
// The recording says "Castellano", "Whitford", "number fourteen": three
// Valley Ridge offensive players (e2e/fixtures/README.md).
// =============================================================================

const missing = missingForPracticeCall();
test.skip(missing.length > 0, `Skipped: the dev server only starts with ${missing.join(", ")}.`);

let account: TestAccount;

test.beforeAll(async () => {
  account = await makeAccount({ name: "Dana Ortiz" });
});

test.afterAll(async () => {
  await account?.remove();
});

const board = (page: Page) => page.getByTestId("game-board");
/** Open boxes that can be seen: a closed box, or one on the layer that isn't showing, doesn't count. */
const openBoxes = (page: Page) => board(page).locator("[data-overlay]:visible");
const newest = (page: Page) => board(page).locator('[data-overlay][data-newest="true"]:visible');
/** A player's resting box or chip, by jersey and name, on the layer showing. */
const box = (page: Page, label: string) => board(page).locator(`[data-rest][aria-label="${label}"]:visible`).first();
/**
 * Taps a player's box. An open box can lie over its neighbours, as on a paper
 * board with a card laid on it, so the tap is sent to the box itself rather
 * than to a point on the screen.
 */
const tap = (page: Page, label: string) => box(page, label).dispatchEvent("click");

async function openPractice(page: Page, baseURL: string) {
  await account.signIn(page.context(), baseURL);
  await page.goto("/setup/try");
  await expect(board(page)).toBeVisible();
  await expect(page.getByTestId("board-status")).toHaveText("Not listening");
}

test("practice opens with the away team on offense and no box open", async ({ page, baseURL }) => {
  await openPractice(page, baseURL!);
  await expect(board(page).getByText("VALLEY RIDGE · OFFENSE")).toBeVisible();
  await expect(board(page).getByText("HARBOR PREP · DEFENSE")).toBeVisible();
  await expect(board(page).getByText("PRACTICE", { exact: true })).toBeVisible();
  await expect(openBoxes(page)).toHaveCount(0);
  // Practice has no game to end.
  await expect(board(page).getByRole("button", { name: "End game" })).toHaveCount(0);
});

test("a tap opens the box; at most three are open, and a fourth closes the oldest", async ({ page, baseURL }) => {
  await openPractice(page, baseURL!);
  await tap(page, "#22 Marco Castellano");
  await expect(newest(page)).toContainText("kass-teh-YAH-no");
  await expect(newest(page)).toContainText("146 car, 943 yds, 11 TD");
  await expect(newest(page)).toContainText("57 yds from 1,000");

  await tap(page, "#7 Theo Whitford");
  await tap(page, "#11 Luis Okonkwo");
  await expect(openBoxes(page)).toHaveCount(3);
  await expect(newest(page)).toContainText("OKONKWO");

  await tap(page, "#2 Kai Lindqvist");
  await expect(openBoxes(page)).toHaveCount(3);
  await expect(newest(page)).toContainText("LINDQVIST");
  // Castellano was the oldest, so his is the one that closed.
  await expect(openBoxes(page).filter({ hasText: "CASTELLANO" })).toHaveCount(0);
  await expect(box(page, "#22 Marco Castellano")).toHaveAttribute("aria-expanded", "false");
});

test("X closes the newest box and the toast says so; 2 closes the second newest", async ({ page, baseURL }) => {
  await openPractice(page, baseURL!);
  await tap(page, "#22 Marco Castellano");
  await tap(page, "#7 Theo Whitford");
  await tap(page, "#11 Luis Okonkwo");

  await page.keyboard.press("x");
  await expect(openBoxes(page)).toHaveCount(2);
  await expect(newest(page)).toContainText("WHITFORD");
  await expect(board(page).locator("[data-toast]")).toBeVisible();
  await expect(board(page).locator("[data-toast]")).toHaveText(/Closed #11 OKONKWO\. X always closes the newest box\./);

  // The debounce swallows a second key pressed straight away, so wait it out.
  await page.waitForTimeout(400);
  await page.keyboard.press("2");
  await expect(openBoxes(page)).toHaveCount(1);
  await expect(newest(page)).toContainText("WHITFORD");

  // The newest box's own button does the same as X.
  await page.waitForTimeout(400);
  await newest(page).getByRole("button", { name: "Wrong player" }).click();
  await expect(openBoxes(page)).toHaveCount(0);
});

test("3 closes the oldest box, with three open and with two", async ({ page, baseURL }) => {
  await openPractice(page, baseURL!);
  await tap(page, "#22 Marco Castellano");
  await tap(page, "#7 Theo Whitford");
  await tap(page, "#11 Luis Okonkwo");

  await page.keyboard.press("3");
  await expect(openBoxes(page)).toHaveCount(2);
  await expect(openBoxes(page).filter({ hasText: "CASTELLANO" })).toHaveCount(0);

  // Two open: the oldest is now the second one.
  await page.waitForTimeout(400);
  await page.keyboard.press("3");
  await expect(openBoxes(page)).toHaveCount(1);
  await expect(newest(page)).toContainText("OKONKWO");
});

test("the old keys do nothing", async ({ page, baseURL }) => {
  await openPractice(page, baseURL!);
  await tap(page, "#22 Marco Castellano");
  for (const key of ["1", "s", "p"]) await page.keyboard.press(key);
  await expect(openBoxes(page)).toHaveCount(1);
});

test("Tab flips possession, and so does the button", async ({ page, baseURL }) => {
  await openPractice(page, baseURL!);
  // Focus on the page itself, not in a field.
  await board(page).getByText("VALLEY RIDGE · OFFENSE").click();
  await page.keyboard.press("Tab");
  await expect(board(page).getByText("HARBOR PREP · OFFENSE")).toBeVisible();
  await expect(board(page).getByText("VALLEY RIDGE · DEFENSE")).toBeVisible();
  await expect(board(page).getByText("VALLEY RIDGE · OFFENSE")).toBeHidden();

  await board(page).getByRole("button", { name: /Flip possession/ }).click();
  await expect(board(page).getByText("VALLEY RIDGE · OFFENSE")).toBeVisible();

  // On another tab, Tab is the browser's again: it moves the focus and flips nothing.
  await board(page).getByRole("tab", { name: "Roster" }).click();
  await page.keyboard.press("Tab");
  await board(page).getByRole("tab", { name: "Board" }).click();
  await expect(board(page).getByText("VALLEY RIDGE · OFFENSE")).toBeVisible();
});

test("two open players with one surname show their first names", async ({ page, baseURL }) => {
  await openPractice(page, baseURL!);
  await tap(page, "#21 Rafael Duarte");
  // One Duarte open: the surname is the heavy part.
  await expect(newest(page)).toHaveAttribute("data-dupe", "false");
  await tap(page, "#6 Mateo Duarte");
  const duartes = openBoxes(page).filter({ hasText: "Duarte" });
  await expect(duartes).toHaveCount(2);
  for (const overlay of await duartes.all()) await expect(overlay).toHaveAttribute("data-dupe", "true");
  // The first name is the heavy, capital one now; the surname steps back.
  await expect(newest(page).getByText("MATEO", { exact: true })).toBeVisible();
  await expect(openBoxes(page).getByText("RAFAEL", { exact: true })).toBeVisible();
  // The usual "first SURNAME" line is still in the page, hidden; none of it can be seen.
  await expect(openBoxes(page).locator("span:visible", { hasText: /^DUARTE$/ })).toHaveCount(0);
});

test("nothing inside the board animates, open or closed", async ({ page, baseURL }) => {
  await openPractice(page, baseURL!);
  await tap(page, "#22 Marco Castellano");
  await tap(page, "#7 Theo Whitford");
  await page.keyboard.press("x");
  const moving = await board(page).evaluate((root) => {
    const found: string[] = [];
    for (const element of [root, ...root.querySelectorAll<HTMLElement>("*")]) {
      const style = getComputedStyle(element);
      const transitions = style.transitionDuration.split(",").some((part) => parseFloat(part) > 0);
      const animated = style.animationName !== "none" && style.animationDuration.split(",").some((part) => parseFloat(part) > 0);
      if (transitions || animated) found.push(`${element.tagName.toLowerCase()}.${String(element.className).slice(0, 60)}`);
    }
    return found;
  });
  expect(moving).toEqual([]);
});

test("nothing on the live board is smaller than 18px", async ({ page, baseURL }) => {
  await openPractice(page, baseURL!);
  await tap(page, "#22 Marco Castellano");
  const small = await board(page).evaluate((root) => {
    const found: string[] = [];
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    while (walker.nextNode()) {
      const text = walker.currentNode.textContent?.trim() ?? "";
      const parent = walker.currentNode.parentElement;
      if (!text || !parent || parent.closest("[hidden]") || parent.closest(".sr-only")) continue;
      const px = parseFloat(getComputedStyle(parent).fontSize);
      if (px < 18) found.push(`${px}px "${text.slice(0, 30)}"`);
    }
    return [...new Set(found)];
  });
  expect(small).toEqual([]);
});

test("Full screen asks the browser for it, and the button says how to leave", async ({ page, baseURL }) => {
  // Headless Chromium has no real full screen, so stand in for it and note that it was asked for.
  await page.addInitScript(() => {
    const flags = window as unknown as { __asked: number; __full: boolean };
    flags.__asked = 0;
    flags.__full = false;
    Object.defineProperty(Document.prototype, "fullscreenElement", { configurable: true, get: () => (flags.__full ? document.documentElement : null) });
    Element.prototype.requestFullscreen = function () {
      flags.__asked += 1;
      flags.__full = true;
      document.dispatchEvent(new Event("fullscreenchange"));
      return Promise.resolve();
    };
    Document.prototype.exitFullscreen = function () {
      flags.__full = false;
      document.dispatchEvent(new Event("fullscreenchange"));
      return Promise.resolve();
    };
  });
  await openPractice(page, baseURL!);
  await board(page).getByRole("button", { name: "Full screen", exact: true }).click();
  expect(await page.evaluate(() => (window as unknown as { __asked: number }).__asked)).toBe(1);
  const exit = board(page).getByRole("button", { name: "Exit full screen" });
  await expect(exit).toBeVisible();

  // Leaving it says so in the alert strip, with a way back.
  await exit.click();
  await expect(board(page).locator('[data-alert="not_listening"], [data-alert="full_screen"]')).toBeVisible();
});

test("a practice name ticks when tapped, and three finish practice", async ({ page, baseURL }) => {
  await openPractice(page, baseURL!);
  const rail = board(page).getByRole("complementary", { name: "Practice" });
  await expect(rail.getByText("0 of 3 opened")).toBeVisible();
  for (const name of ["Castellano", "Whitford", "Okonkwo"]) await rail.getByRole("button", { name }).click();
  await expect(rail.getByText("That's it. Set up your real game.")).toBeVisible();
  // Practice is setup's third step now (build phase 5), so the way on is the last step.
  await expect(rail.getByRole("link", { name: "Finish setup" })).toHaveAttribute("href", "/setup/done");
  await expect(openBoxes(page)).toHaveCount(3);
});

test("a heard name opens the right box, and three names in a row off the field flip the ball", async ({ page, baseURL }) => {
  await openPractice(page, baseURL!);
  // Give Harbor Prep the ball first, so Valley Ridge's offense is NOT on the board.
  await board(page).getByRole("button", { name: /Flip possession/ }).click();
  await expect(board(page).getByText("HARBOR PREP · OFFENSE")).toBeVisible();

  // The fake microphone plays the practice call when the mic opens.
  await board(page).getByRole("button", { name: "Start listening" }).first().click();
  await expect(page.getByTestId("board-status")).toHaveText("Listening", { timeout: 30_000 });

  // "Castellano", then "Whitford": two names that aren't on the field showing.
  // Each opens as a pop-up in the corner, and the board does not flip yet.
  await expect(board(page).locator('[data-box="pop"]:visible')).toHaveCount(2, { timeout: 90_000 });
  await expect(board(page).locator('[data-box="pop"]:visible').filter({ hasText: "CASTELLANO" })).toHaveCount(1);
  await expect(board(page).locator('[data-box="pop"]:visible').filter({ hasText: "WHITFORD" })).toHaveCount(1);
  await expect(board(page).getByText("HARBOR PREP · OFFENSE")).toBeVisible();

  // "Number fourteen" is the third in a row, so the board flips back to Valley Ridge.
  await expect(board(page).getByText("VALLEY RIDGE · OFFENSE")).toBeVisible({ timeout: 60_000 });
  await expect(newest(page)).toContainText("PEMBERTON");
  await expect(openBoxes(page).filter({ hasText: "WHITFORD" })).toHaveCount(1);
  // The matcher shows #14 and #40 together when it hears "fourteen" (a teen and
  // its "-ty" partner, as it always has), so three boxes are open and the oldest is gone.
  await expect(openBoxes(page)).toHaveCount(3);
  // Everyone open has his own box on the field now, so the corner stack is empty.
  await expect(board(page).locator('[data-box="pop"]:visible')).toHaveCount(0);
  // Three practice names were said.
  await expect(board(page).getByText("That's it. Set up your real game.")).toBeVisible();
});

test("Safari is sent to Use Chrome or Edge, which says what still works", async ({ browser, baseURL }) => {
  const context = await browser.newContext({
    userAgent: "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Safari/605.1.15",
  });
  const page = await context.newPage();
  await account.signIn(context, baseURL!);
  // The live board's own address. (Setup's practice step tells Safari in place instead, since build phase 5: e2e/setup.spec.ts.)
  await page.goto("/games/any-game/live");
  await page.waitForURL("**/use-chrome");
  await expect(page.getByText("YOU'RE USING SAFARI")).toBeVisible();
  await expect(page.getByRole("heading", { level: 1 })).toContainText("in Chrome or Edge.");
  await expect(page.getByRole("link", { name: "Continue to my teams" })).toHaveAttribute("href", "/teams");
  await expect(page.getByText("[PLACEHOLDER: TESTING]")).toBeVisible();
  await context.close();
});
