import { createServer, type Server } from "node:http";
import { expect, test, type Page } from "@playwright/test";
import pg from "pg";
import data from "../lib/practice/basketball.json";
import { compose } from "../lib/yourBoard/compose";
import { PRESETS } from "../lib/yourBoard/presets";
import { FEED_PORT, LIVE_STATS_ACCOUNT } from "../playwright.config";
import { seedPractice } from "../scripts/seedPractice.mjs";
import { sidearmGame, line } from "../test/fixtures/sidearmGame";
import { NO_DATABASE, hasDatabase, openTile, sideScroll, signIn, smallText, testEmail, upcomingPractice } from "./helpers";

// Live stats from SIDEARM (Jed, Dec 29) with a stand-in feed: the account that has them links the game, the board shows the
// numbers and keeps up with them, says so when they're old, and nobody else sees any of it. Every name is made up.

const ZONE = "America/Chicago";
test.use({ timezoneId: ZONE, viewport: { width: 1280, height: 800 } });

// Coming up, or the hourly cleanup takes it as a draft nobody started; the feed gives the same date.
const practice = upcomingPractice(data, ZONE, 1);
const [year, month, day] = practice.data.matchup.game_date.split("-");
const game = { Date: `${month}/${day}/${year}` };
let feed: Server;
let answer: () => { status: number; body: string };
const serve = (points: number, home: number) => {
  answer = () => ({
    status: 200,
    body: JSON.stringify(
      sidearmGame({
        home: {
          name: "Ashford Glen",
          score: home,
          rows: [
            ["0", "Jaylen", "Pruitt", line(points)],
            ["05", "Kacper", "Przybylski", line(13)],
            ["11", "Isaiah", "Carter", line(12)],
            ["99", "Nobody", "Ofours", line(12)],
          ],
        },
        game,
        away: { name: "Kettle Creek", score: 38, rows: [["3", "Tyson", "Hargrove", line(15)]] },
      }),
    ),
  });
};
test.beforeAll(async () => {
  feed = createServer((request, response) => {
    const { status, body } = request.url === "/ashfordglen/mbball/game.json?detail=full" ? answer() : { status: 404, body: "" };
    response.writeHead(status, { "Content-Type": "application/json" }).end(body);
  });
  await new Promise<void>((done) => feed.listen(FEED_PORT, "127.0.0.1", done));
});
test.afterAll(() => new Promise((done) => feed.close(done)));

async function withDb<T>(run: (db: pg.Client) => Promise<T>): Promise<T> {
  const db = new pg.Client({ connectionString: process.env.DATABASE_URL });
  await db.connect();
  return run(db).finally(() => db.end());
}
const seed = (email: string) =>
  withDb(async (db) => {
    const { rows } = await db.query("select id from users where email = $1", [email]);
    const { gameId } = await seedPractice(db, rows[0].id, practice.data, { timeZone: ZONE });
    return { gameId, user: rows[0].id as string };
  });
const bar = (page: Page) => page.locator("[data-live-stats]");
const shot = async (page: Page, name: string) => {
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/${name}.png` });
};

test.describe("Live stats", () => {
  test.skip(!hasDatabase(), NO_DATABASE);

  test("links a game, shows its numbers on both boards, keeps up, and says when they're old", async ({ page }) => {
    test.setTimeout(240_000);
    serve(14, 41);
    // The one account in LIVE_STATS_ACCOUNTS: a fresh start each run.
    await withDb((db) => db.query("delete from users where email = $1", [LIVE_STATS_ACCOUNT]));
    await signIn(page, LIVE_STATS_ACCOUNT);
    const { gameId, user } = await seed(LIVE_STATS_ACCOUNT);

    await page.goto("/games");
    await page.getByRole("link", { name: "Live stats" }).click();
    const address = page.getByLabel("The game's SIDEARM live stats address");
    await expect(async () => {
      await address.fill("https://example.com/ashfordglen/mbball");
      await page.getByRole("button", { name: "Check" }).click({ timeout: 1_000 });
      await expect(page.getByText("Paste a SIDEARM live stats address")).toBeVisible({ timeout: 2_000 });
    }).toPass({ timeout: 60_000 });
    await address.fill("https://sidearmstats.com/ashfordglen/mbball/");
    await page.getByRole("button", { name: "Check" }).click();
    await expect(page.getByText("3 of 4 players matched")).toBeVisible();
    await expect(page.getByText("#99 Nobody Ofours")).toBeVisible();
    expect(await smallText(page)).toEqual([]);
    await page.getByRole("button", { name: "Save", exact: true }).click();
    await page.getByRole("link", { name: "Open the board" }).click();

    await expect(bar(page)).toContainText("Kettle Creek 38, Ashford Glen 41 · 2nd half, 12:34", { timeout: 60_000 });
    await expect(bar(page)).toContainText("1 not matched");
    await openTile(page, "Jaylen Pruitt");
    const open = page.getByRole("article", { name: "Jaylen Pruitt, open" }).locator("[data-tonight]");
    await expect(open).toHaveText("Tonight: 14 PTS, 5-9 FG, 2-4 3P, 2-6 FT, 6 REB, 3 AST, 2 STL, 0 BLK, 1 TO, 2 PF, 24 MIN");
    await expect(page.locator("[data-tonight='rest']:visible").first()).toContainText("Tonight");
    await shot(page, "built-in-1280");

    // The next basket, without touching the board: the tile stays open.
    serve(16, 43);
    await expect(open).toContainText("16 PTS", { timeout: 25_000 });
    await expect(bar(page)).toContainText("Ashford Glen 43");
    // Rows is drawn again: its lines are filled at once.
    await page.getByRole("button", { name: "Rows" }).click();
    await expect(open).toContainText("16 PTS");
    await shot(page, "rows-1280");

    // The feed goes down: the numbers stay, and say how old they are.
    answer = () => ({ status: 503, body: "" });
    await expect(open).toContainText(/^\d+ sec ago: 16 PTS/, { timeout: 60_000 });
    await expect(bar(page)).toContainText("Old numbers, from");
    // It comes back with the last game, which it keeps up between games: no numbers at all.
    answer = () => ({ status: 200, body: JSON.stringify(sidearmGame({ game: { Date: "12/01/2026", IsComplete: true } })) });
    await expect(bar(page)).toContainText("isn't showing this game yet", { timeout: 25_000 });
    await expect(open).toHaveText("");

    // An uploaded board has them too.
    serve(14, 41);
    await withDb(async (db) => {
      const { rows } = await db.query("insert into board_templates (owner_id, sport, name, spec) values ($1, 'basketball', 'Mine', $2) returning id", [
        user,
        JSON.stringify(compose(PRESETS.basketball[0].facts)),
      ]);
      await db.query("update users set board_layouts = $2 where id = $1", [user, JSON.stringify({ basketball: `mine:${rows[0].id}` })]);
    });
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.reload();
    await expect(page.locator(".yb")).toBeVisible();
    await openTile(page, "Jaylen Pruitt");
    await expect(open).toContainText("Tonight: 14 PTS", { timeout: 25_000 });
    await expect(open).toBeVisible();
    // Made room for: nothing in the open tile is past its edge.
    expect(
      await page.locator(".yb-tile[data-open]").evaluate((tile) => {
        const face = tile.querySelector("[data-face='open']")!;
        return face.getBoundingClientRect().bottom - tile.getBoundingClientRect().bottom;
      }),
    ).toBeLessThanOrEqual(1);
    await shot(page, "yours-1440");
    // Every last name is whole beside an open tile, on both screens.
    for (const [width, height] of [
      [1440, 900],
      [1280, 800],
    ]) {
      await page.setViewportSize({ width, height });
      await page.waitForTimeout(500);
      const cut = await page.locator(".yb-name:visible").evaluateAll((names) =>
        names.flatMap((name) => {
          const last = name.querySelector(".yb-last");
          return last && last.getBoundingClientRect().right > name.getBoundingClientRect().right + 1 ? [last.textContent] : [];
        }),
      );
      expect(cut, `${width}`).toEqual([]);
      await shot(page, `yours-${width}-names`);
    }
    expect(await smallText(page)).toEqual([]);
    expect(await sideScroll(page)).toBeLessThanOrEqual(0);
  });

  test("nobody else sees any of it", async ({ page }) => {
    test.setTimeout(120_000);
    const email = await signIn(page, testEmail("no-live-stats"));
    const { gameId } = await seed(email);
    await withDb((db) => db.query("update called_games set live_stats_feed = 'ashfordglen/mbball' where id = $1", [gameId]));
    await page.goto("/games");
    await expect(page.getByRole("link", { name: "Test board" })).toBeVisible();
    await expect(page.getByRole("link", { name: "Live stats" })).toHaveCount(0);
    expect((await page.request.get(`/api/games/${gameId}/live-stats`)).status()).toBe(404);
    await page.goto(`/games/${gameId}/live-stats`);
    await expect(page.getByLabel("The game's SIDEARM live stats address")).toHaveCount(0);
    await page.goto(`/games/${gameId}/test-board`);
    await expect(page.locator(".pb [data-tile]").first()).toBeVisible();
    await expect(bar(page)).toHaveCount(0);
    await openTile(page, "Jaylen Pruitt");
    await shot(page, "without-1280");
    await page.getByRole("button", { name: "Rows" }).click();
    await shot(page, "without-rows-1280");
  });
});
