import { readFileSync } from "node:fs";
import { expect, test, type Page } from "@playwright/test";
import pg from "pg";
import { NO_DATABASE, hasDatabase, placedOnRows, sideScroll, signIn, smallText, testEmail } from "./helpers";

// The Teams tab (SPEC, Home Screen, "Teams"; Jed, Dec 1) against the test
// database: the rows, the warning on anything more than eight days old, the
// hover color, sorting and search, Delete with its undo line, the team page,
// and the drop box before there's a team (the upload engine's answer faked
// with page.route, as in roster.spec.ts). Every name is made up.

async function withDb<T>(fn: (db: pg.Client) => Promise<T>): Promise<T> {
  const db = new pg.Client({ connectionString: process.env.DATABASE_URL });
  await db.connect();
  try {
    return await fn(db);
  } finally {
    await db.end();
  }
}

type Seed = { school: string; mascot: string; color: string | null; rosterDays: number; statsDays: number | null; updatedDays: number };

/** Gives the account these teams, each with one player, stats when statsDays is set, and its dates. */
async function seedTeams(email: string, teams: Seed[]): Promise<Record<string, string>> {
  return withDb(async (db) => {
    const {
      rows: [{ id: owner }],
    } = await db.query("select id from users where email = $1", [email]);
    const ids: Record<string, string> = {};
    for (const t of teams) {
      const {
        rows: [{ id }],
      } = await db.query(
        `insert into rosters (owner_id, school, mascot, sport, season, roster_key, primary_color, updated_at, roster_at, stats_at)
         values ($1, $2, $3, 'football', '2026-27', $4, $5, now() - make_interval(days => $6), now() - make_interval(days => $7),
                 case when $8::int is null then null else now() - make_interval(days => $8::int) end)
         returning id`,
        [owner, t.school, t.mascot, `${t.school.toLowerCase()}|football`, t.color, t.updatedDays, t.rosterDays, t.statsDays],
      );
      await db.query(`insert into roster_players (roster_id, owner_id, sort_order, jersey, last_name, season_lines) values ($1, $2, 0, '7', 'Harrow', $3)`, [
        id,
        owner,
        t.statsDays === null ? [] : ["Rushing: YDS 140"],
      ]);
      ids[t.school] = id;
    }
    return ids;
  });
}

const teamExists = (id: string) => withDb(async (db) => (await db.query("select 1 from rosters where id = $1", [id])).rowCount === 1);

const LAKEVIEW: Seed = { school: "Lakeview", mascot: "Lakers", color: "#1d4e89", rosterDays: 12, statsDays: 1, updatedDays: 1 };
const HARBOR: Seed = { school: "Harbor Point", mascot: "Pirates", color: null, rosterDays: 3, statsDays: null, updatedDays: 3 };
const MESA: Seed = { school: "Mesa Grande", mascot: "Coyotes", color: "#8b1e2d", rosterDays: 0, statsDays: null, updatedDays: 0 };

const rows = (page: Page) => page.getByRole("table").getByRole("row");
async function names(page: Page): Promise<string[]> {
  await page.getByRole("table").getByRole("link").first().waitFor();
  return page.getByRole("table").getByRole("link").allTextContents();
}
const undoLine = (page: Page, name: string) => page.getByRole("cell", { name: `${name} deleted. Undo` });

test.describe("the Teams tab", () => {
  test.skip(!hasDatabase(), NO_DATABASE);

  test("rows newest first, the eight-day warning, the hover color, sorting, search and the team page", async ({ page }) => {
    const email = await signIn(page, testEmail("teams"));
    const ids = await seedTeams(email, [LAKEVIEW, HARBOR, MESA]);
    await page.goto("/teams");

    expect(await names(page)).toEqual(["Mesa Grande Coyotes", "Lakeview Lakers", "Harbor Point Pirates"]);
    const lakeview = rows(page).filter({ hasText: "Lakeview Lakers" });
    await expect(lakeview).toContainText("Yesterday");
    // The roster is 12 days old; the stats are a day old, so only one warning.
    await expect(lakeview.getByRole("button", { name: "12 days. May not be up-to-date." })).toHaveCount(1);
    await expect(lakeview.getByRole("button", { name: /May not be up-to-date/ })).toHaveCount(1);
    await expect(rows(page).filter({ hasText: "Harbor Point" })).toContainText("No");

    // The name turns the team's color on hover, and only then.
    const link = page.getByRole("link", { name: "Lakeview Lakers" });
    const before = await link.evaluate((el) => getComputedStyle(el).color);
    await link.hover();
    await expect.poll(() => link.evaluate((el) => getComputedStyle(el).color)).toBe("rgb(29, 78, 137)");
    expect(before).not.toBe("rgb(29, 78, 137)");

    await page.getByRole("button", { name: "Team", exact: true }).click();
    expect(await names(page)).toEqual(["Harbor Point Pirates", "Lakeview Lakers", "Mesa Grande Coyotes"]);
    await page.getByRole("button", { name: "Team", exact: true }).click();
    expect(await names(page)).toEqual(["Mesa Grande Coyotes", "Lakeview Lakers", "Harbor Point Pirates"]);
    await page.getByRole("button", { name: "Stats" }).click();
    expect((await names(page))[0]).toBe("Lakeview Lakers");

    await page.getByRole("searchbox", { name: "Search teams" }).fill("pirates");
    expect(await names(page)).toEqual(["Harbor Point Pirates"]);
    await page.getByRole("searchbox", { name: "Search teams" }).fill("curling");
    await expect(page.getByText("No team matches")).toBeVisible();
    await page.getByRole("searchbox", { name: "Search teams" }).fill("");

    // The team page (a placeholder until it is built).
    await page.goto(`/teams/${ids["Mesa Grande"]}`);
    await expect(page.getByRole("heading", { level: 1, name: "Mesa Grande Coyotes" })).toBeVisible();
  });

  test("a click on the row's empty space opens the team page", async ({ page }) => {
    const email = await signIn(page, testEmail("teams-click"));
    const ids = await seedTeams(email, [HARBOR]);
    await page.goto("/teams");
    const row = rows(page).filter({ hasText: "Harbor Point" });
    await expect(row).toBeVisible();
    expect(await placedOnRows(page), "Safari would stretch these over the whole page").toEqual([]);
    // Every column of the row, beside its words.
    for (const cell of [0, 1, 2, 3, 4, 5]) {
      const box = (await row.getByRole("cell").nth(cell).boundingBox())!;
      await page.mouse.click(box.x + box.width - 3, box.y + 4);
      await expect(page, `column ${cell + 1}`).toHaveURL(new RegExp(`/teams/${ids["Harbor Point"]}$`));
      await expect(page.getByRole("heading", { level: 1, name: "Harbor Point Pirates" })).toBeVisible();
      await page.goBack();
      await expect(row).toBeVisible();
    }
    // Once for the keyboard and for a screen reader.
    await expect(row.getByRole("link")).toHaveCount(1);
  });

  test("Delete becomes an undo line; Undo brings the team back; otherwise it's gone after 8 seconds", async ({ page }) => {
    test.setTimeout(60_000);
    const email = await signIn(page, testEmail("teams-delete"));
    const ids = await seedTeams(email, [LAKEVIEW, HARBOR]);
    await page.goto("/teams");

    await page.getByRole("button", { name: "Delete Lakeview Lakers" }).click();
    await expect(undoLine(page, "Lakeview Lakers")).toBeVisible();
    await expect(page.getByRole("button", { name: "Undo" })).toBeFocused();
    // A search that hides and shows the undo line again leaves the keyboard where it was.
    const search = page.getByRole("searchbox", { name: "Search teams" });
    await search.fill("harbor");
    await expect(undoLine(page, "Lakeview Lakers")).toHaveCount(0);
    await search.fill("");
    await expect(undoLine(page, "Lakeview Lakers")).toBeVisible();
    await expect(search).toBeFocused();
    await page.getByRole("button", { name: "Undo" }).click();
    await expect(page.getByRole("link", { name: "Lakeview Lakers" })).toBeVisible();
    expect(await teamExists(ids.Lakeview)).toBe(true);

    await page.getByRole("button", { name: "Delete Lakeview Lakers" }).click();
    await expect(undoLine(page, "Lakeview Lakers")).toBeVisible();
    expect(await teamExists(ids.Lakeview)).toBe(true);
    await expect(undoLine(page, "Lakeview Lakers")).toHaveCount(0, { timeout: 12_000 });
    await expect.poll(() => teamExists(ids.Lakeview)).toBe(false);
    expect(await names(page)).toEqual(["Harbor Point Pirates"]);
    await page.reload();
    expect(await names(page)).toEqual(["Harbor Point Pirates"]);
  });

  test("leaving the page during the undo line deletes the team then", async ({ page }) => {
    const email = await signIn(page, testEmail("teams-leave"));
    const ids = await seedTeams(email, [HARBOR]);
    await page.goto("/teams");
    await page.getByRole("button", { name: "Delete Harbor Point Pirates" }).click();
    await page.getByRole("link", { name: "Home" }).click();
    await expect(page).toHaveURL(/\/home$/);
    await expect.poll(() => teamExists(ids["Harbor Point"])).toBe(false);
  });

  test("before there's a team, the drop box makes one and it shows in the list", async ({ page }) => {
    await signIn(page, testEmail("teams-empty"));
    await page.goto("/teams");
    await expect(page.getByText("No teams yet. Drop a roster and the team is made for you.")).toBeVisible();
    await expect(page.getByRole("searchbox")).toHaveCount(0);
    await page.route("**/api/uploads/read", (route) =>
      route.fulfill({
        json: {
          files: [
            {
              index: 0,
              ok: true,
              source: "pdf",
              kinds: ["roster"],
              team: { school: "Los Angeles", mascot: "Rams", level: null, sport: "Football", sportCode: "football", season: "2026-27", color: "#003594" },
              otherTeams: [],
              players: [{ number: "9", first: "Marcus", last: "Tobin", position: "QB", grade: "", height: "", weight: "", pronunciation: null, unsure: false }],
              stats: [],
              schedule: [],
            },
          ],
          problems: [],
        },
      }),
    );
    // The drop box is off until the page has loaded.
    await expect(page.getByRole("button", { name: "Choose files" })).toBeEnabled();
    await page.locator('input[type="file"]').setInputFiles({
      name: "roster.pdf",
      mimeType: "application/pdf",
      buffer: readFileSync("test/fixtures/uploads/hs-football-roster.pdf"),
    });
    await expect(page.getByRole("link", { name: "Los Angeles Rams" })).toBeVisible();
    await expect(rows(page).filter({ hasText: "Los Angeles Rams" })).toContainText("Today");
  });

  for (const [width, height] of [
    [1280, 800],
    [1440, 900],
  ] as const) {
    test(`no text under 18px and no side scroll at ${width}x${height}`, async ({ page }) => {
      await page.setViewportSize({ width, height });
      const email = await signIn(page, testEmail(`teams-size-${width}`));
      await page.goto("/teams");
      expect(await smallText(page)).toEqual([]);
      expect(await sideScroll(page)).toBeLessThanOrEqual(0);
      await seedTeams(email, [LAKEVIEW, HARBOR, MESA]);
      await page.reload();
      await expect(page.getByRole("link", { name: "Lakeview Lakers" })).toBeVisible();
      expect(await smallText(page)).toEqual([]);
      expect(await sideScroll(page)).toBeLessThanOrEqual(0);
    });
  }
});
