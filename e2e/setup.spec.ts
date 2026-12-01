import { expect, test, type Page } from "@playwright/test";
import { missingForPracticeCall } from "../playwright.config";
import { makeAccount, type TestAccount } from "./session";

// =============================================================================
// Setup (build phase 5), in a real browser: a new account's first page, the
// four steps, what each saves, and the old /onboarding address. Each test
// makes its own account, because setup changes the account as it goes.
// The names on the boards are made up.
// =============================================================================

const missing = missingForPracticeCall();
test.skip(missing.length > 0, `Skipped: the dev server only starts with ${missing.join(", ")}.`);

const accounts: TestAccount[] = [];
async function fresh(page: Page, baseURL: string, name = "Dana Ortiz"): Promise<TestAccount> {
  const account = await makeAccount({ name, fresh: true });
  accounts.push(account);
  await account.signIn(page.context(), baseURL);
  return account;
}
test.afterAll(async () => {
  for (const account of accounts) await account.remove();
});

const chip = (page: Page, name: string) => page.getByRole("button", { name, exact: true });
const board = (page: Page) => page.getByTestId("game-board");
const step = (page: Page) => page.getByRole("list", { name: "Setup progress" }).locator('[aria-current="step"]');

test("a new account lands on setup, and the whole way through saves what was chosen", async ({ page, baseURL }) => {
  const account = await fresh(page, baseURL!);
  await page.goto("/home");
  await expect(page).toHaveURL(/\/setup\/about$/);
  await expect(step(page)).toContainText("ABOUT YOU");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("What do you call?");
  await expect(page.getByLabel("What should we call you?")).toHaveValue("Dana");
  await expect(page.getByText("Pick a sport to see which boards you'll get.")).toBeVisible();

  await page.getByLabel("What should we call you?").fill("Coach Dana");
  await chip(page, "Football").click();
  await chip(page, "Basketball").click();
  await chip(page, "Lacrosse").click();
  await chip(page, "TV play-by-play").click();
  await expect(page.getByText("Boards: B1 Number lookup, B2 Starters first, B3 Compact grid.")).toBeVisible();
  await expect(page.getByText("Boxes open to pronunciation, stats and a storyline.")).toBeVisible();
  await page.getByRole("button", { name: "Continue" }).click();

  // Step 2: the template, with the real board beside it.
  await expect(page).toHaveURL(/\/setup\/template$/);
  await expect(step(page)).toContainText("TEMPLATE");
  await expect(page.getByRole("radio", { name: /F1 · Position boxes/ })).toHaveAttribute("aria-checked", "true");
  await expect(page.getByText("PREVIEW · F1 POSITION BOXES")).toBeVisible();
  await page.getByRole("radio", { name: /F3 · Number order/ }).click();
  await expect(page.getByText("PREVIEW · F3 NUMBER ORDER")).toBeVisible();
  await page.getByRole("tab", { name: "BASKETBALL" }).click();
  await page.getByRole("radio", { name: /B2 · Starters first/ }).click();
  await page.getByRole("tab", { name: "FOOTBALL" }).click();
  await page.getByRole("button", { name: "Use F3" }).click();

  // Step 3: practice, on the board just chosen.
  await expect(page).toHaveURL(/\/setup\/try$/);
  await expect(step(page)).toContainText("TRY IT");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Press Start listening and read three names out loud.");
  await expect(board(page)).toBeVisible();
  await expect(board(page).getByText("PRACTICE", { exact: true })).toBeVisible();
  // F3 is number order: every player in his unit by number, with no bench row under it.
  await expect(board(page).getByText("VALLEY RIDGE · OFFENSE")).toBeVisible();
  await expect(board(page).getByText("BENCH + SPECIALISTS")).toHaveCount(0);
  for (const name of ["Castellano", "Whitford", "Okonkwo"]) await board(page).locator("[data-practice]").filter({ hasText: name }).click();
  // Three names opened: the rail says so and offers the way on.
  await expect(board(page).getByText("That's it. Set up your real game.")).toBeVisible();
  await board(page).getByRole("link", { name: "Finish setup" }).click();

  // Done: what was chosen, and where to go next.
  await expect(page).toHaveURL(/\/setup\/done$/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("You're set, Coach Dana.");
  const summary = page.getByRole("heading", { name: "YOUR SETUP" }).locator("..");
  await expect(summary).toContainText("Football, Basketball");
  await expect(summary).toContainText("TV play-by-play");
  await expect(summary).toContainText("F3 · Number order, B2 · Starters first");
  await expect(summary).toContainText(/Chrome on this computer/);
  await expect(page.getByRole("link", { name: "Add your first team" })).toHaveAttribute("href", "/teams/new");
  await expect(page.getByRole("link", { name: "Go to Home" })).toHaveAttribute("href", "/home");

  expect(await account.setup()).toEqual({
    displayName: "Coach Dana",
    sports: ["football", "basketball", "lacrosse"],
    roles: ["tv_pbp"],
    football: "F3",
    basketball: "B2",
    onboarded: true,
  });

  // Set up once: Home no longer sends this account back.
  await page.getByRole("link", { name: "Go to Home" }).click();
  await expect(page).toHaveURL(/\/home$/);
});

test("About you: Continue with no sport says what to pick and takes the keyboard there", async ({ page, baseURL }) => {
  const account = await fresh(page, baseURL!);
  await page.goto("/setup/about");
  await chip(page, "Soccer").click();
  await page.getByRole("button", { name: "Continue" }).click();
  const error = page.getByText("Pick at least one sport so we can set up your board.");
  await expect(error).toBeVisible();
  await expect(error).toBeFocused();
  await expect(page).toHaveURL(/\/setup\/about$/);
  expect((await account.setup()).onboarded).toBe(false);

  await chip(page, "Ice hockey").click();
  await expect(error).toHaveCount(0);
  await page.getByRole("button", { name: "Continue" }).click();
  // Ice hockey has one board, so there is nothing to pick.
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Your board is the number lookup.");
  expect(await account.setup()).toMatchObject({ sports: ["soccer", "ice_hockey"], onboarded: true });
  await page.getByRole("link", { name: "Continue" }).click();
  await expect(page).toHaveURL(/\/setup\/try$/);
});

test("Skip for now goes on with nothing said, and setup is not asked again", async ({ page, baseURL }) => {
  const account = await fresh(page, baseURL!);
  await page.goto("/setup");
  await expect(page).toHaveURL(/\/setup\/about$/);
  await page.getByRole("button", { name: "Skip for now" }).click();
  await expect(page).toHaveURL(/\/setup\/template$/);
  // Nothing picked, so football's boards are shown: there is always a board to look at.
  await expect(page.getByRole("radio", { name: /F1 · Position boxes/ })).toBeVisible();
  expect(await account.setup()).toMatchObject({ sports: [], roles: [], onboarded: true });
  await page.goto("/home");
  await expect(page).toHaveURL(/\/home$/);
});

test("the templates work from the keyboard, and Back goes back", async ({ page, baseURL }) => {
  await fresh(page, baseURL!);
  await page.goto("/setup/about");
  await chip(page, "Basketball").click();
  await page.getByRole("button", { name: "Continue" }).click();
  await expect(page).toHaveURL(/\/setup\/template$/);
  const first = page.getByRole("radio", { name: /B1 · Number lookup/ });
  await first.focus();
  await page.keyboard.press("ArrowDown");
  await expect(page.getByRole("radio", { name: /B2 · Starters first/ })).toBeFocused();
  await expect(page.getByRole("radio", { name: /B2 · Starters first/ })).toHaveAttribute("aria-checked", "true");
  await expect(page.getByRole("button", { name: "Use B2" })).toBeVisible();
  await page.keyboard.press("ArrowUp");
  await expect(first).toHaveAttribute("aria-checked", "true");
  // The picture of the board can't be tabbed into or clicked.
  expect(await page.locator("section[aria-label='Preview'] [inert]").count()).toBe(1);
  await page.getByRole("link", { name: "← Back" }).click();
  await expect(page).toHaveURL(/\/setup\/about$/);
  await expect(chip(page, "Basketball")).toHaveAttribute("aria-pressed", "true");
});

test("someone who calls basketball practises on the basketball board", async ({ page, baseURL }) => {
  await fresh(page, baseURL!);
  await page.goto("/setup/about");
  await chip(page, "Basketball").click();
  await page.getByRole("button", { name: "Continue" }).click();
  await page.getByRole("button", { name: "Use B1" }).click();
  await expect(page).toHaveURL(/\/setup\/try$/);
  await expect(board(page).getByText("MESA VERDE · HOME")).toBeVisible();
  await board(page).locator("[data-practice]").filter({ hasText: "Villanueva" }).click();
  await expect(board(page).locator("[data-overlay]:visible")).toContainText("VILLANUEVA");
  // Nothing on the practice board is under 18px, as on the live board.
  const small = await board(page).evaluate((root) =>
    [...root.querySelectorAll<HTMLElement>("*")].filter((element) => element.offsetParent !== null && element.childNodes.length > 0 && [...element.childNodes].some((node) => node.nodeType === 3 && node.textContent?.trim()) && parseFloat(getComputedStyle(element).fontSize) < 17.5).length,
  );
  expect(small).toBe(0);
  await page.getByRole("link", { name: "Skip", exact: true }).click();
  await expect(page).toHaveURL(/\/setup\/done$/);
});

test("the old /onboarding address goes to setup, and the pages fit a phone", async ({ page, baseURL }) => {
  await fresh(page, baseURL!);
  await page.goto("/onboarding");
  await expect(page).toHaveURL(/\/setup\/about$/);
  await page.setViewportSize({ width: 390, height: 844 });
  for (const path of ["/setup/about", "/setup/template", "/setup/done"]) {
    await page.goto(path);
    await expect(page.locator(".sb").first()).toBeVisible();
    await expect(page.locator("[data-old-chrome]")).toBeHidden();
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth), path).toBeLessThanOrEqual(0);
    const small = await page.evaluate(() =>
      [...document.querySelectorAll<HTMLElement>("main button, main input, main a, header button")]
        .filter((element) => !element.closest("[inert]") && element.offsetParent !== null && element.getBoundingClientRect().height < 43.5)
        .map((element) => `${element.tagName} "${(element.textContent || "").trim().slice(0, 30)}" ${Math.round(element.getBoundingClientRect().height)}px`),
    );
    expect(small, path).toEqual([]);
  }
});

test("in Safari, step 3 says practice needs Chrome or Edge, and setup still finishes", async ({ browser, baseURL }) => {
  const context = await browser.newContext({
    userAgent: "Mozilla/5.0 (Macintosh; Intel Mac OS X 14_5) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Safari/605.1.15",
  });
  const page = await context.newPage();
  try {
    await fresh(page, baseURL!);
    await page.goto(`${baseURL}/setup/try`);
    await expect(page.getByRole("heading", { name: "Practice needs Chrome or Edge on a laptop." })).toBeVisible();
    // Nobody is thrown out of setup: the page stays, and the way on is right there.
    await expect(page).toHaveURL(/\/setup\/try$/);
    await expect(page.getByTestId("game-board")).toHaveCount(0);
    await page.getByRole("main").getByRole("link", { name: "Finish setup" }).last().click();
    await expect(page).toHaveURL(/\/setup\/done$/);
    await expect(page.getByText("The live board needs Chrome or Edge on a laptop.")).toBeVisible();
  } finally {
    await context.close();
  }
});
