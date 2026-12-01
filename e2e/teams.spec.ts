import { expect, test, type Page } from "@playwright/test";
import { missingForPracticeCall } from "../playwright.config";
import { makeAccount, seedAccount, type TestAccount } from "./session";

// =============================================================================
// Teams (build phase 7a), in a real browser: the list with its search and
// "Needs a look", a team's page with each tab, a pronunciation typed in place
// and saved, and Delete. Each test makes its own account and made-up teams.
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

const VR = {
  school: "Valley Ridge",
  color: "#1b2a4a",
  players: ["Whitford", "Castellano", "Abara"],
  unsaid: ["Abara"],
  stats: { Whitford: { pass_cmp: 142, pass_att: 221, pass_yds: 1884 }, Castellano: { rush_att: 146, rush_yds: 943, rush_td: 11 } },
  schedule: [
    { inDays: -7, opponent: "Mesa Verde", score: [28, 24] as [number, number] },
    { inDays: 3, opponent: "Harbor Prep" },
  ],
};
const HP = { school: "Harbor Prep", color: "#6e1a2b", players: ["Okonkwo", "Lindqvist"] };
const MV = { school: "Mesa Verde", sport: "basketball", color: "#1f5b3a", players: ["Villanueva"] };

test("a new account's Teams page says how to add the first team", async ({ page, baseURL }) => {
  await account(page, baseURL!);
  await page.goto("/teams");
  await expect(page.getByRole("heading", { name: "No teams yet" })).toBeVisible();
  await expect(page.getByRole("main").getByRole("link", { name: "Add team" })).toHaveAttribute("href", "/teams/new");
  await expect(page.getByText("Files are read, then deleted. We never store them.")).toBeVisible();
});

test("the list shows every team and what needs a look, and searches and filters as you type", async ({ page, baseURL }) => {
  const made = await account(page, baseURL!);
  const ids = await seedAccount(made.userId, { teams: [VR, HP, MV], drafts: [{ inDays: 3, away: "Valley Ridge", home: "Harbor Prep" }] });
  await page.goto("/teams");
  const rows = page.getByRole("table", { name: "Your teams" }).getByRole("row");
  await expect(rows).toHaveCount(4);
  const vr = rows.filter({ hasText: "Valley Ridge" });
  await expect(vr).toContainText("1 PRONUNCIATION");
  await expect(vr).toContainText("1 game");
  await expect(rows.filter({ hasText: "Harbor Prep" })).toContainText("NO STATS YET");
  await expect(rows.filter({ hasText: "Mesa Verde" })).toContainText("Not used yet");
  await expect(vr.getByRole("link", { name: /^Update/ })).toHaveAttribute("href", `/teams/${ids["Valley Ridge"]}/upload`);

  await page.getByLabel("Search").fill("ridge");
  await expect(rows).toHaveCount(2);
  await page.getByLabel("Search").fill("");
  await page.getByLabel("Sport").selectOption("basketball");
  await expect(rows).toHaveCount(2);
  await expect(rows.nth(1)).toContainText("Mesa Verde");

  await page.getByLabel("Search").fill("Lakeview");
  await expect(page.getByText('No teams match "Lakeview"')).toBeVisible();
  await page.getByRole("button", { name: "Clear search" }).click();
  await expect(rows).toHaveCount(4);
});

test("a team's page: roster with a pronunciation typed in place and saved, stats, schedule and games", async ({ page, baseURL }) => {
  const made = await account(page, baseURL!);
  const ids = await seedAccount(made.userId, { teams: [VR, HP], drafts: [{ inDays: 3, away: "Valley Ridge", home: "Harbor Prep" }] });
  const team = `/teams/${ids["Valley Ridge"]}`;
  await page.goto("/teams");
  await page.getByRole("table", { name: "Your teams" }).getByRole("link", { name: "Valley Ridge", exact: true }).click();
  await expect(page).toHaveURL(new RegExp(`${team}$`));
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Valley Ridge");
  await expect(page.getByRole("link", { name: "ROSTER", exact: true })).toHaveAttribute("aria-current", "page");
  await expect(page.getByRole("link", { name: "Upload new files" })).toHaveAttribute("href", `${team}/upload`);

  // Missing pronunciation: one player, filtered, then typed and saved.
  await page.getByText("Missing pronunciation (1)").click();
  const roster = page.getByRole("table", { name: "Roster" });
  await expect(roster.getByRole("row")).toHaveCount(2);
  const box = page.getByLabel("Pronunciation for #3 Abara");
  await box.fill("ah-BAR-ah, ah-BAH-rah");
  await expect(roster.getByRole("status").filter({ hasText: "Saved" })).toBeVisible();
  // It stays saved: after a reload the filter's count is 0 and the box keeps it.
  await page.reload();
  await expect(page.getByText("Missing pronunciation (0)")).toBeVisible();
  await expect(page.getByLabel("Pronunciation for #3 Abara")).toHaveValue("ah-BAR-ah, ah-BAH-rah");

  await page.getByRole("link", { name: "STATS", exact: true }).click();
  await expect(page).toHaveURL(new RegExp(`${team}\\?tab=stats$`));
  // Football's stats come a category at a time: Passing first (the design's order), then Rushing when it is picked.
  await expect(page.getByRole("table", { name: "Passing" })).toContainText("1884");
  await expect(page.getByRole("table", { name: "Rushing" })).toHaveCount(0);
  await page.getByText("Rushing", { exact: true }).click();
  await expect(page.getByRole("table", { name: "Rushing" })).toContainText("943");
  await expect(page.getByText("Blank means the upload didn't have it. We never fill in a number.")).toBeVisible();

  await page.getByRole("link", { name: "SCHEDULE", exact: true }).click();
  const schedule = page.getByRole("table", { name: "Schedule and results" });
  await expect(schedule.getByRole("row", { name: /Mesa Verde/ })).toContainText("28-24");
  await expect(schedule.getByRole("row", { name: /Harbor Prep/ })).toContainText("NEXT");
  await expect(page.getByText("Record 1-0")).toBeVisible();

  await page.getByRole("link", { name: "GAMES", exact: true }).click();
  await expect(page.getByRole("table", { name: "Games that use this team" })).toContainText("Valley Ridge at Harbor Prep");
});

test("Delete team asks first, says what goes with it, then goes back to the list", async ({ page, baseURL }) => {
  const made = await account(page, baseURL!);
  const ids = await seedAccount(made.userId, { teams: [VR, HP], drafts: [{ inDays: 3, away: "Valley Ridge", home: "Harbor Prep" }] });
  await page.goto(`/teams/${ids["Harbor Prep"]}`);
  await page.getByRole("button", { name: "Delete team" }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog).toContainText("Delete Harbor Prep football?");
  await expect(dialog).toContainText("This removes 2 players, their pronunciations, stats and schedule. You can't undo it.");
  await expect(dialog).toContainText("It's used in 1 game.");
  await dialog.getByRole("button", { name: "Cancel" }).click();
  await expect(dialog).toBeHidden();
  await page.getByRole("button", { name: "Delete team" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Delete team" }).click();
  await expect(page).toHaveURL(/\/teams$/);
  await expect(page.getByRole("table", { name: "Your teams" }).getByRole("row")).toHaveCount(2);
});

test("another account's team is not found, and the old Cards page goes to the team", async ({ page, baseURL }) => {
  const other = await makeAccount();
  accounts.push(other);
  const theirs = await seedAccount(other.userId, { teams: [HP] });
  const made = await account(page, baseURL!);
  const mine = await seedAccount(made.userId, { teams: [VR] });
  const response = await page.goto(`/teams/${theirs["Harbor Prep"]}`);
  expect(response?.status()).toBe(404);
  await page.goto(`/teams/${mine["Valley Ridge"]}/cards`);
  await expect(page).toHaveURL(new RegExp(`/teams/${mine["Valley Ridge"]}$`));
});

test("the Teams pages fit a laptop and a phone, with nothing to click under 44px", async ({ page, baseURL }) => {
  const made = await account(page, baseURL!);
  const ids = await seedAccount(made.userId, { teams: [VR, HP] });
  for (const width of [1440, 390]) {
    await page.setViewportSize({ width, height: 900 });
    for (const path of ["/teams", `/teams/${ids["Valley Ridge"]}`, `/teams/${ids["Valley Ridge"]}?tab=stats`, `/teams/${ids["Valley Ridge"]}?tab=schedule`]) {
      await page.goto(path);
      await expect(page.locator(".sb").first()).toBeVisible();
      await expect(page.locator("[data-old-chrome]")).toHaveCount(0);
      expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth), `${path} at ${width}`).toBeLessThanOrEqual(0);
      const small = await page.evaluate(() =>
        [...document.querySelectorAll<HTMLElement>("main a, main button, main input:not([type=radio]), main select, header a")]
          .filter((element) => element.offsetParent !== null && element.getBoundingClientRect().height < 43.5)
          .map((element) => `${element.tagName} "${(element.textContent || element.getAttribute("aria-label") || "").trim().slice(0, 30)}" ${Math.round(element.getBoundingClientRect().height)}px`),
      );
      expect(small, `${path} at ${width}`).toEqual([]);
    }
  }
});
