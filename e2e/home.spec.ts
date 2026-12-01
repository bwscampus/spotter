import { expect, test, type Page } from "@playwright/test";
import { missingForPracticeCall } from "../playwright.config";
import { makeAccount, seedAccount, type TestAccount } from "./session";

// =============================================================================
// Home (build phase 6), in a real browser: the checklist for an account that
// hasn't called a game yet, and the returning view for one that has. Each
// test makes its own account and made-up teams.
// =============================================================================

const missing = missingForPracticeCall();
test.skip(missing.length > 0, `Skipped: the dev server only starts with ${missing.join(", ")}.`);

const accounts: TestAccount[] = [];
async function account(page: Page, baseURL: string): Promise<TestAccount> {
  const made = await makeAccount({ name: "Dana Ortiz" });
  accounts.push(made);
  await made.signIn(page.context(), baseURL);
  return made;
}
test.afterAll(async () => {
  for (const made of accounts) await made.remove();
});

const VR = { school: "Valley Ridge", color: "#1b2a4a", players: ["Castellano", "Whitford", "Abara"] };
const HP = { school: "Harbor Prep", color: "#6e1a2b", players: ["Okonkwo", "Lindqvist", "Adeyemi-Walsh"], unsaid: ["Adeyemi-Walsh", "Lindqvist"] };

const checklist = (page: Page) => page.getByRole("region", { name: "Get ready for your first game." }).getByRole("listitem");

test("a new account sees the checklist: account done, first team next, and what game night needs", async ({ page, baseURL }) => {
  await account(page, baseURL!);
  await page.goto("/home");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Get ready for your first game.");
  await expect(page.getByText("WELCOME, DANA")).toBeVisible();
  await expect(page.getByText("1 of 6")).toBeVisible();
  await expect(checklist(page)).toHaveCount(6);
  await expect(checklist(page).nth(0)).toContainText("Set up your account (done)");
  await expect(checklist(page).nth(1).getByRole("link", { name: "Add team" })).toHaveAttribute("href", "/teams/new");
  // One button: only the next step has one.
  await expect(page.getByRole("region", { name: "Get ready for your first game." }).getByRole("link")).toHaveCount(1);
  await expect(page.getByRole("region", { name: "WHAT YOU NEED ON GAME NIGHT" })).toContainText("Chrome or Edge");
  await expect(page.getByText("Files are read, then deleted. We never store them.")).toBeVisible();
  await expect(page.getByRole("link", { name: /Practice on a sample board/ })).toHaveAttribute("href", "/setup/try");
  // The new header, and not the old one.
  await expect(page.getByRole("navigation", { name: "App" }).getByRole("link", { name: "Home" })).toHaveAttribute("aria-current", "page");
  await expect(page.locator("[data-old-chrome]")).toHaveCount(0);
});

test("the checklist moves on with the account: two teams in, the names to check are next and go to the right team", async ({ page, baseURL }) => {
  const made = await account(page, baseURL!);
  const ids = await seedAccount(made.userId, { teams: [VR, HP] });
  await page.goto("/home");
  await expect(page.getByText("3 of 6")).toBeVisible();
  await expect(checklist(page).nth(3)).toContainText("Check pronunciations (next)");
  await expect(checklist(page).nth(3).getByRole("link", { name: "Check names" })).toHaveAttribute("href", `/teams/${ids["Harbor Prep"]}`);
  await expect(checklist(page).nth(4)).toContainText("After teams");
});

test("a returning account sees its next game, what's left for it, its games to come, its teams and its last game", async ({ page, baseURL }) => {
  const made = await account(page, baseURL!);
  const ids = await seedAccount(made.userId, {
    teams: [VR, HP],
    drafts: [
      { inDays: 3, away: "Valley Ridge", home: "Harbor Prep" },
      { inDays: 10, home: "Harbor Prep" },
    ],
    games: [{ away: "Valley Ridge", home: "Harbor Prep", daysAgo: 6, rating: 4 }],
  });
  await page.goto("/home");

  const next = page.getByRole("region", { name: /VALLEY RIDGE at HARBOR PREP/ });
  await expect(next).toContainText("IN 3 DAYS");
  await expect(next).toContainText("Football · Board F1 Position boxes");
  // The made-up teams have rosters but no season stats.
  await expect(next).toContainText("✓ ROSTERS · NO STATS");
  await expect(next.getByRole("link", { name: "2 MISSING · FIX" })).toHaveAttribute("href", `/teams/${ids["Harbor Prep"]}`);
  await expect(next).toContainText("GAME DAY");
  await expect(next.getByRole("button", { name: "Start game" })).toBeVisible();
  await expect(next.getByRole("link", { name: "Open game" })).toHaveAttribute("href", /\/games\/new\?draft=/);

  const upcoming = page.getByRole("region", { name: "UPCOMING GAMES" });
  await expect(upcoming.getByRole("row")).toHaveCount(3);
  await expect(upcoming.getByRole("row").nth(1)).toContainText("2 TO FIX");
  await expect(upcoming.getByRole("row").nth(2)).toContainText("NEEDS AWAY TEAM");
  await expect(upcoming.getByRole("link", { name: "All games →" })).toHaveAttribute("href", "/games");

  const teams = page.getByRole("region", { name: "YOUR TEAMS" });
  await expect(teams.getByRole("link", { name: "Valley Ridge" })).toHaveAttribute("href", `/teams/${ids["Valley Ridge"]}`);
  await expect(page.getByRole("region", { name: "LAST GAME" })).toContainText("Rated 4 of 5");
  await expect(page.getByText("Get ready for your first game.")).toHaveCount(0);
});

test("Start game makes the game in this browser and opens the mic check", async ({ page, baseURL }) => {
  const made = await account(page, baseURL!);
  await seedAccount(made.userId, {
    teams: [VR, HP],
    drafts: [{ inDays: 0, away: "Valley Ridge", home: "Harbor Prep" }],
    games: [{ away: "Harbor Prep", home: "Valley Ridge", daysAgo: 7 }],
  });
  await page.goto("/home");
  await expect(page.getByText("NEXT GAME").first()).toContainText("TODAY");
  await page.getByRole("button", { name: "Start game" }).click();
  await expect(page).toHaveURL(/\/games\/[^/]+\/mic-check$/);
  await expect(page.getByRole("heading", { name: "Mic check" })).toBeVisible();

  // Back on Home, the game open in this browser is offered first.
  await page.goto("/home");
  const strip = page.getByRole("status").filter({ hasText: "Game in progress" });
  await expect(strip).toContainText("Valley Ridge at Harbor Prep");
  await expect(strip.getByRole("link", { name: "Back to the board" })).toHaveAttribute("href", /\/games\/[^/]+\/live$/);
});

test("with nothing on the calendar, the top says so and offers New game", async ({ page, baseURL }) => {
  const made = await account(page, baseURL!);
  await seedAccount(made.userId, { teams: [VR], games: [{ away: "Valley Ridge", home: "Harbor Prep", daysAgo: 2 }] });
  await page.goto("/home");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Nothing on the calendar.");
  await expect(page.getByRole("main").getByRole("link", { name: "New game" })).toHaveAttribute("href", "/games/new");
  await expect(page.getByRole("region", { name: "LAST GAME" })).toContainText("Not rated");
});

test("Home fits a laptop and a phone, with nothing to click under 44px", async ({ page, baseURL }) => {
  const made = await account(page, baseURL!);
  await seedAccount(made.userId, {
    teams: [VR, HP],
    drafts: [{ inDays: 2, away: "Valley Ridge", home: "Harbor Prep" }],
    games: [{ away: "Valley Ridge", home: "Harbor Prep", daysAgo: 6 }],
  });
  for (const width of [1440, 390]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/home");
    await expect(page.getByRole("button", { name: "Start game" })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth), `at ${width}`).toBeLessThanOrEqual(0);
    const small = await page.evaluate(() =>
      [...document.querySelectorAll<HTMLElement>("main a, main button, header a, header button")]
        .filter((element) => element.offsetParent !== null && element.getBoundingClientRect().height < 43.5)
        .map((element) => `${element.tagName} "${(element.textContent || element.getAttribute("aria-label") || "").trim().slice(0, 30)}" ${Math.round(element.getBoundingClientRect().height)}px`),
    );
    expect(small, `at ${width}`).toEqual([]);
  }
});
