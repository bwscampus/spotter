import { expect, test } from "@playwright/test";
import pg from "pg";
import { NO_DATABASE, hasDatabase, placedOnRows, sideScroll, signIn, smallText, testEmail } from "./helpers";

// The Games tab (SPEC, Home Screen "Games" and "Scheduled Games"; Jed, Dec 2)
// against the test database: the Create game button, scheduled games above
// completed ones, the reminder switch, the row's four buttons, a click on a
// row to change the game, search, and Delete with its undo line. Every name is
// made up.

async function withDb<T>(fn: (db: pg.Client) => Promise<T>): Promise<T> {
  const db = new pg.Client({ connectionString: process.env.DATABASE_URL });
  await db.connect();
  try {
    return await fn(db);
  } finally {
    await db.end();
  }
}

const DAY = 24 * 60 * 60 * 1000;

/** Two basketball teams, a scheduled game between them in `days` days at 7:00 PM local, and one completed game. */
async function seed(email: string, days = 2): Promise<{ scheduled: string; ended: string; home: string; away: string }> {
  return withDb(async (db) => {
    const {
      rows: [{ id: owner }],
    } = await db.query("select id from users where email = $1", [email]);
    const team = async (school: string, mascot: string) =>
      (
        await db.query(
          "insert into rosters (owner_id, school, mascot, sport, season, roster_key) values ($1, $2, $3, 'basketball', '2026-27', $4) returning id",
          [owner, school, mascot, `${school.toLowerCase()}|basketball`],
        )
      ).rows[0].id as string;
    const home = await team("Harbor Point", "Mariners");
    const away = await team("Linden Grove", "Lions");
    const at = new Date(Date.now() + days * DAY);
    at.setHours(19, 0, 0, 0);
    const {
      rows: [{ id: scheduled }],
    } = await db.query(
      `insert into called_games (owner_id, status, started_at, game_date, home_roster_id, away_roster_id, sport, starts_at, time_zone)
       values ($1, 'draft', null, $2::date, $3, $4, 'basketball', $5, 'America/Chicago') returning id`,
      [owner, at.toISOString().slice(0, 10), home, away, at],
    );
    const {
      rows: [{ id: ended }],
    } = await db.query(
      `insert into called_games (owner_id, status, started_at, ended_at, game_date, home_school, away_school, home_score, away_score)
       values ($1, 'ended', now() - interval '5 days', now() - interval '5 days', current_date - 5, 'Mesa Grande Coyotes', 'Harbor Point Mariners', 58, 51)
       returning id`,
      [owner],
    );
    return { scheduled, ended, home, away };
  });
}

const gameRow = (id: string) =>
  withDb(async (db) => (await db.query("select reminders from called_games where id = $1", [id])).rows[0] as { reminders: boolean } | undefined);

test.describe("the Games tab", () => {
  test.skip(!hasDatabase(), NO_DATABASE);

  test("scheduled above completed, the reminder switch, the row's buttons, and search", async ({ page }) => {
    const email = await signIn(page, testEmail("games"));
    const ids = await seed(email);
    await page.getByRole("banner").getByRole("link", { name: "Games", exact: true }).click();
    await expect(page.getByRole("heading", { level: 1, name: "Games" })).toBeVisible();
    // With games in it, the header has the one Create game (Jed, Dec 30).
    await expect(page.getByRole("main").getByRole("link", { name: "Create game" })).toHaveCount(0);

    const scheduled = page.getByRole("table", { name: /scheduled games/ });
    const completed = page.getByRole("table", { name: /completed games/ });
    await expect(scheduled).toContainText("Linden Grove Lions at Harbor Point Mariners");
    await expect(scheduled).toContainText("7:00 PM");
    await expect(completed).toContainText("Harbor Point Mariners at Mesa Grande Coyotes");
    await expect(completed).toContainText("51-58");

    // Reminder emails: on by default, and the switch saves.
    const reminders = scheduled.getByRole("switch", { name: /Reminder emails/ });
    await expect(reminders).toHaveAttribute("aria-checked", "true");
    await reminders.click();
    await expect(reminders).toHaveAttribute("aria-checked", "false");
    await expect.poll(async () => (await gameRow(ids.scheduled))?.reminders).toBe(false);

    // The five buttons, Print among them, and no Mic check (Jed, Dec 6).
    await expect(scheduled.getByRole("link", { name: "Mic check" })).toHaveCount(0);
    for (const [name, path] of [
      ["Test board", `/games/${ids.scheduled}/test-board`],
      ["Invite", `/games/${ids.scheduled}/invite`],
      ["Print", `/games/${ids.scheduled}/print`],
      ["Start game", `/games/start?game=${ids.scheduled}`],
    ] as const) {
      await expect(scheduled.getByRole("link", { name, exact: true })).toHaveAttribute("href", path);
    }
    await expect(scheduled.getByRole("link", { name: /^Edit / })).toHaveAttribute("href", `/games/new?game=${ids.scheduled}`);
    // The test board is the game's real board (Jed, Dec 6), open at once with nothing to pick (Jed, Dec 22).
    await scheduled.getByRole("link", { name: "Test board", exact: true }).click();
    await expect(page).toHaveURL(new RegExp(`/games/${ids.scheduled}/test-board$`));
    await expect(page.getByRole("button", { name: "Boxes", exact: true })).toBeVisible();
    await expect(page.getByText("No players saved for the Lions. Add them on the team's page.")).toBeVisible();
    // An old Mic check link or bookmark lands on the test board too.
    await page.goto(`/games/${ids.scheduled}/mic-check`);
    await expect(page).toHaveURL(new RegExp(`/games/${ids.scheduled}/test-board$`));

    await page.goto("/games");
    await page.getByRole("searchbox", { name: "Search games" }).fill("coyotes");
    await expect(page.getByText("No scheduled game matches “coyotes”.")).toBeVisible();
    await expect(page.getByRole("table", { name: /completed games/ })).toContainText("Mesa Grande Coyotes");
  });

  test("a click on a scheduled row opens it to edit, says what isn't saved, and Save changes saves it", async ({ page }) => {
    const email = await signIn(page, testEmail("games-edit"));
    const ids = await seed(email);
    await page.goto("/games");
    const link = page.getByRole("link", { name: "Linden Grove Lions at Harbor Point Mariners", exact: true });
    await expect(link).toBeVisible();
    expect(await placedOnRows(page), "Safari would stretch these over the whole page").toEqual([]);
    // The far side of the row, away from the link's own words.
    const partner = (await page.getByRole("row").filter({ has: link }).getByRole("cell").nth(2).boundingBox())!;
    await page.mouse.click(partner.x + partner.width - 3, partner.y + partner.height - 4);
    await expect(page.getByRole("heading", { level: 1, name: "Edit game" })).toBeVisible();
    await expect(page.getByRole("combobox", { name: "Home", exact: true })).toHaveValue("Harbor Point Mariners");
    await expect(page.getByRole("combobox", { name: "Away", exact: true })).toHaveValue("Linden Grove Lions");

    await expect(page.getByLabel("Start time")).toHaveValue("19:00");
    await expect(page.getByText("Not saved yet")).toHaveCount(0);
    await page.getByLabel("Start time").fill("18:30");
    await expect(page.getByText("Not saved yet")).toBeVisible();
    // Leaving asks before losing it (Jed, Dec 30).
    let asked = "";
    page.once("dialog", (dialog) => {
      asked = dialog.message();
      void dialog.dismiss();
    });
    await page.getByRole("banner").getByRole("link", { name: "Teams", exact: true }).click();
    await expect.poll(() => asked).not.toBe("");
    await expect(page.getByLabel("Start time")).toHaveValue("18:30");
    await page.getByRole("button", { name: "Save changes" }).click();

    await expect(page).toHaveURL(/\/games\?scheduled=/);
    await expect(page.getByRole("table", { name: /scheduled games/ })).toContainText("6:30 PM");
    const count = await withDb(async (db) => (await db.query("select count(*)::int as n from called_games where home_roster_id = $1", [ids.home])).rows[0].n);
    expect(count).toBe(1);
  });

  test("Start game asks on a day that isn't the game's, and starts it when told to (Jed, Dec 30)", async ({ page }) => {
    const email = await signIn(page, testEmail("games-start-asks"));
    const ids = await seed(email);
    await page.goto("/games");
    const scheduled = page.getByRole("table", { name: /scheduled games/ });
    const status = async () => (await withDb((db) => db.query("select status from called_games where id = $1", [ids.scheduled]))).rows[0].status;
    await scheduled.getByRole("link", { name: "Start game", exact: true }).click();
    await expect(scheduled.getByText(/^This game is .+\. Start it now\?$/)).toBeVisible();
    await scheduled.getByRole("button", { name: "Not now" }).click();
    await expect(scheduled.getByText(/Start it now\?$/)).toHaveCount(0);
    expect(await status()).toBe("draft");

    await scheduled.getByRole("link", { name: "Start game", exact: true }).click();
    await scheduled.getByRole("button", { name: "Start it now" }).click();
    await expect(page).toHaveURL(new RegExp(`/games/${ids.scheduled}/live$`), { timeout: 20_000 });
    expect(await status()).toBe("live");
  });

  test("a game whose team was deleted says so, and offers another team instead of buttons that can't work", async ({ page }) => {
    const email = await signIn(page, testEmail("games-team-gone"));
    const ids = await seed(email);
    await page.goto("/teams");
    await page.getByRole("button", { name: /^Delete Linden Grove Lions/ }).click();
    await expect(page.getByText("Linden Grove Lions deleted. Its scheduled game will need another team.").first()).toBeVisible();
    // Leaving the page deletes what's waiting at once.
    await page.getByRole("link", { name: "Games", exact: true }).click();
    await expect.poll(async () => await withDb(async (db) => (await db.query("select 1 from rosters where id = $1", [ids.away])).rowCount)).toBe(0);
    await page.goto("/games");
    const scheduled = page.getByRole("table", { name: /scheduled games/ });
    await expect(scheduled).toContainText("Linden Grove at Harbor Point Mariners");
    await expect(scheduled).toContainText("One of its teams was deleted.");
    for (const name of ["Test board", "Print", "Start game"]) await expect(scheduled.getByRole("link", { name, exact: true })).toHaveCount(0);
    await scheduled.getByRole("link", { name: "Pick another team" }).click();
    await expect(page.getByText("This game's away team was deleted. Pick another above, or add it here.")).toBeVisible();
  });

  test("a team in a live game can't be deleted from under its board", async ({ page }) => {
    const email = await signIn(page, testEmail("games-team-live"));
    const ids = await seed(email);
    await withDb((db) =>
      db.query("update called_games set status = 'live', started_at = now(), home_school = 'Harbor Point', away_school = 'Linden Grove' where id = $1", [
        ids.scheduled,
      ]),
    );
    await page.goto("/teams");
    await page.getByRole("button", { name: /^Delete Linden Grove Lions/ }).click();
    await expect(page.getByText("Linden Grove Lions is in a live game. End the game first, then delete the team.")).toBeInViewport();
    await expect(page.getByRole("button", { name: "Undo" })).toHaveCount(0);
  });

  test("the scheduled note reads in the announcer's own time zone from the first draw", async ({ browser }) => {
    const context = await browser.newContext({ timezoneId: "Pacific/Auckland" });
    const page = await context.newPage();
    const errors: string[] = [];
    page.on("pageerror", (error) => errors.push(String(error)));
    await signIn(page, testEmail("games-note"));
    await page.goto("/games?scheduled=2027-02-03T03:00:00.000Z");
    await expect(page.getByRole("status").getByText("Scheduled for Wed, Feb 3, 4:00 PM")).toBeVisible();
    expect(errors).toEqual([]);
    await context.close();
  });

  test("Delete shows an undo line; Undo puts the game back, and otherwise it's deleted", async ({ page }) => {
    const email = await signIn(page, testEmail("games-delete"));
    const ids = await seed(email);
    await page.goto("/games");
    const name = "Linden Grove Lions at Harbor Point Mariners";
    await page.getByRole("button", { name: `Delete ${name}` }).click();
    await expect(page.getByRole("cell", { name: `${name} deleted. Undo` })).toBeVisible();
    await page.getByRole("button", { name: "Undo" }).click();
    await expect(page.getByRole("link", { name, exact: true })).toBeVisible();

    await page.getByRole("button", { name: `Delete ${name}` }).click();
    // Leaving the page deletes what's waiting at once.
    await page.goto("/home");
    await expect.poll(async () => await gameRow(ids.scheduled)).toBeUndefined();
  });

  test("no games: the empty lines, and Create game", async ({ page }) => {
    await signIn(page, testEmail("games-empty"));
    await page.goto("/games");
    await expect(page.getByText("No games scheduled.")).toBeVisible();
    await expect(page.getByText("No games called yet.")).toBeVisible();
    await expect(page.getByRole("searchbox")).toHaveCount(0);
    await expect(page.getByRole("main").getByRole("link", { name: "Create game" })).toHaveAttribute("href", "/games/new");
  });

  for (const [width, height] of [
    [1280, 800],
    [1440, 900],
  ] as const) {
    test(`no text under 18px and no side scroll at ${width}x${height}`, async ({ page }) => {
      await page.setViewportSize({ width, height });
      const email = await signIn(page, testEmail(`games-size-${width}`));
      await seed(email);
      await page.goto("/games");
      await expect(page.getByRole("table", { name: /scheduled games/ })).toBeVisible();
      expect(await smallText(page)).toEqual([]);
      expect(await sideScroll(page)).toBeLessThanOrEqual(0);
    });
  }
});
