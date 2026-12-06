import { expect, test } from "@playwright/test";
import pg from "pg";
import { NO_DATABASE, hasDatabase, sideScroll, signIn, smallText, testEmail } from "./helpers";

// Home (SPEC, Home Screen; Jed, Dec 2) against the test database: a new
// account's checklist and empty activity, then a busy account's next games,
// the welcome line, the buttons, the checklist's ticks, and the period
// picker. Every name is made up.

async function withDb<T>(fn: (db: pg.Client) => Promise<T>): Promise<T> {
  const db = new pg.Client({ connectionString: process.env.DATABASE_URL });
  await db.connect();
  try {
    return await fn(db);
  } finally {
    await db.end();
  }
}

const HOUR = 60 * 60 * 1000;

/** Two teams and four scheduled games (one passed), made 40 days ago and 3 days ago. */
async function seedBusy(email: string): Promise<string[]> {
  return withDb(async (db) => {
    const {
      rows: [{ id: owner }],
    } = await db.query("select id from users where email = $1", [email]);
    await db.query("update users set name = 'Dana Reyes' where id = $1", [owner]);
    const team = async (school: string, mascot: string) =>
      (
        await db.query(
          "insert into rosters (owner_id, school, mascot, sport, season, roster_key, created_at) values ($1, $2, $3, 'basketball', '2026-27', $4, now() - interval '40 days') returning id",
          [owner, school, mascot, `${school.toLowerCase()}|basketball`],
        )
      ).rows[0].id as string;
    const home = await team("Harbor Point", "Mariners");
    const away = await team("Linden Grove", "Lions");
    const ids: string[] = [];
    for (const [hours, made] of [
      [24, 3],
      [48, 3],
      [72, 40],
      [96, 40],
      [-24, 40],
    ]) {
      const at = new Date(Date.now() + hours * HOUR);
      const {
        rows: [{ id }],
      } = await db.query(
        `insert into called_games (owner_id, status, started_at, game_date, home_roster_id, away_roster_id, sport, starts_at, time_zone, created_at)
         values ($1, 'draft', null, $2::date, $3, $4, 'basketball', $5, 'America/Chicago', now() - make_interval(days => $6)) returning id`,
        [owner, at.toISOString().slice(0, 10), home, away, at, made],
      );
      ids.push(id);
    }
    return ids;
  });
}

test.describe("Home", () => {
  test.skip(!hasDatabase(), NO_DATABASE);

  test("a new account: the welcome line, the buttons, the checklist and the empty activity", async ({ page }) => {
    await signIn(page, testEmail("home-new"));
    await page.goto("/home");
    await expect(page.getByText(/^(Welcome back|Good to see you|Ready for game day|Your boards are ready|Back in the booth)/)).toBeVisible();
    await expect(page.getByRole("heading", { name: /Your next game/ })).toHaveCount(0);

    for (const [name, href] of [
      ["Create a team", "/teams?create=team"],
      ["Create a game", "/games/new"],
      ["View games", "/games"],
    ]) {
      await expect(page.getByRole("link", { name, exact: true })).toHaveAttribute("href", href);
    }

    const checklist = page.getByRole("region", { name: "Your first game" });
    await expect(checklist.getByText("Account created (done)")).toBeVisible();
    await expect(checklist.getByRole("link", { name: "Create your first game" })).toHaveAttribute("href", "/games/new");
    await expect(page.getByText("Your numbers show up here once you’ve made a team and a game.")).toBeVisible();
    await expect(page.getByRole("group", { name: "Time period" })).toHaveCount(0);

    // Create a team opens Teams with the drop box.
    await page.getByRole("link", { name: "Create a team", exact: true }).click();
    await expect(page).toHaveURL(/\/teams\?create=team/);
    await expect(page.getByRole("button", { name: "Choose files" })).toBeVisible();
  });

  test("a busy account: the next three games, the ticks, and the period picker", async ({ page }) => {
    const email = await signIn(page, testEmail("home-busy"));
    const ids = await seedBusy(email);
    await page.goto("/home");

    await expect(page.getByText(/Dana[.?]$/)).toBeVisible();
    const upcoming = page.getByRole("region", { name: "Your next games" });
    // The three soonest upcoming, not the fourth, and not the one that passed.
    await expect(upcoming.getByRole("link", { name: "Start game" })).toHaveCount(3);
    await expect(upcoming.getByRole("link", { name: "Test board" }).first()).toHaveAttribute("href", `/games/${ids[0]}/test-board`);
    await expect(upcoming.getByRole("link", { name: "Mic check" })).toHaveCount(0);
    await expect(upcoming.getByRole("link", { name: "View all games" })).toHaveAttribute("href", "/games");

    const checklist = page.getByRole("region", { name: "Your first game" });
    await expect(checklist.getByText("Roster uploaded (done)")).toBeVisible();
    await expect(checklist.getByText("Create your first game (done)")).toBeVisible();
    await expect(checklist.getByText(/mic check/i)).toHaveCount(0);
    await expect(checklist.getByRole("link", { name: "Invite a booth partner" })).toHaveAttribute("href", `/games/${ids[0]}/invite`);

    // 1m: the two games made 3 days ago. All: all five, and both teams.
    const activity = page.getByRole("region", { name: "Your activity" });
    const gamesCreated = activity.getByText("Games created").locator("..");
    await expect(gamesCreated).toContainText("2");
    await activity.getByRole("button", { name: "All time" }).click();
    await expect(gamesCreated).toContainText("5");
    await expect(activity.getByText("Teams created").locator("..")).toContainText("2");
  });

  for (const [width, height] of [
    [1280, 800],
    [1440, 900],
  ] as const) {
    test(`no text under 18px and no side scroll at ${width}x${height}`, async ({ page }) => {
      await page.setViewportSize({ width, height });
      const email = await signIn(page, testEmail(`home-size-${width}`));
      await seedBusy(email);
      await page.goto("/home");
      await expect(page.getByRole("region", { name: "Your next games" })).toBeVisible();
      expect(await smallText(page)).toEqual([]);
      expect(await sideScroll(page)).toBeLessThanOrEqual(0);
    });
  }
});
