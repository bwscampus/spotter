import { expect, test } from "@playwright/test";
import pg from "pg";
import { NO_DATABASE, hasDatabase, signIn, testEmail } from "./helpers";

// Print (SPEC, Print and Sharing; Jed, Dec 6) against the test database: the
// Print link on a scheduled game opens its print page, which offers the
// announcer's own board once they've picked one, the classic board and the
// partner sheet, on 11x17 or 8.5x11; Print opens the print window, and only the
// pages print. Another account's game is not found. Every name is made up.

async function withDb<T>(fn: (db: pg.Client) => Promise<T>): Promise<T> {
  const db = new pg.Client({ connectionString: process.env.DATABASE_URL });
  await db.connect();
  try {
    return await fn(db);
  } finally {
    await db.end();
  }
}

/** Two basketball teams with two players each, and a game between them in two days at 7:00 PM Central. */
async function seed(email: string): Promise<{ game: string; owner: string }> {
  return withDb(async (db) => {
    const {
      rows: [{ id: owner }],
    } = await db.query("select id from users where email = $1", [email]);
    const team = async (school: string, mascot: string, players: [string, string, string][]) => {
      const {
        rows: [{ id }],
      } = await db.query(
        "insert into rosters (owner_id, school, mascot, sport, season, roster_key, primary_color) values ($1, $2, $3, 'basketball', '2026-27', $4, '#1d4f91') returning id",
        [owner, school, mascot, `${school.toLowerCase()}|basketball`],
      );
      for (const [i, [jersey, first, last]] of players.entries()) {
        await db.query(
          "insert into roster_players (roster_id, owner_id, sort_order, jersey, first_name, last_name, position, season_lines) values ($1, $2, $3, $4, $5, $6, 'G', $7)",
          [id, owner, i, jersey, first, last, ["GP 10, PTS 140, REB 40"]],
        );
      }
      return id as string;
    };
    const home = await team("Harbor Point", "Mariners", [
      ["4", "Jeremiah", "Okonkwo"],
      ["12", "Tomas", "Lindgren"],
    ]);
    const away = await team("Linden Grove", "Lions", [
      ["3", "Desmond", "Achterberg"],
      ["22", "Rafael", "Quintanilla"],
    ]);
    const at = new Date(Date.now() + 2 * 24 * 60 * 60 * 1000);
    at.setUTCHours(25, 0, 0, 0);
    const {
      rows: [{ id: game }],
    } = await db.query(
      `insert into called_games (owner_id, status, started_at, game_date, home_roster_id, away_roster_id, sport, starts_at, time_zone)
       values ($1, 'draft', null, $2::date, $3, $4, 'basketball', $5, 'America/Chicago') returning id`,
      [owner, new Date(at.getTime() - 6 * 60 * 60 * 1000).toISOString().slice(0, 10), home, away, at],
    );
    return { game, owner };
  });
}

test.describe("Print", () => {
  test.skip(!hasDatabase(), NO_DATABASE);

  test("Games' Print opens the game's print page: the classic board, the partner sheet, and only the pages print", async ({ page }) => {
    const email = await signIn(page, testEmail("print"));
    const { game } = await seed(email);
    await page.goto("/games");
    await page
      .getByRole("table", { name: /scheduled games/ })
      .getByRole("link", { name: "Print", exact: true })
      .click();
    await expect(page).toHaveURL(new RegExp(`/games/${game}/print$`));
    await expect(page.getByRole("heading", { level: 1, name: "Print" })).toBeVisible();
    // Next keeps the Games page hidden in the document, and the sheet repeats the matchup: the page's own line.
    await expect(
      page
        .getByRole("main")
        .getByRole("paragraph")
        .filter({ hasText: /^Linden Grove Lions at Harbor Point Mariners$/, visible: true }),
    ).toBeVisible();
    await expect(page.getByText(/^[A-Z][a-z]+day, [A-Z][a-z]+ \d{1,2}, 7:00 PM$/).first()).toBeVisible();

    // No board picked yet: there's no "My board", and the classic board is chosen.
    await expect(page.getByRole("button", { name: /^My board/ })).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Classic board" })).toHaveAttribute("aria-pressed", "true");
    const pages = page.locator("[data-print-pages]");
    await expect(pages.locator("[data-sheet]")).toHaveCount(1);
    await expect(pages).toContainText(/okonkwo/i);
    await expect(pages).toContainText(/quintanilla/i);
    await expect(pages).toContainText("Made with StatCast · thestatcast.com");

    // 8.5 x 11: one team per page.
    await page.getByRole("button", { name: "8.5 x 11" }).click();
    await expect(pages.locator("[data-sheet]")).toHaveCount(2);

    // The partner sheet: one page, and no paper choice.
    await page.getByRole("button", { name: "Partner sheet" }).click();
    await expect(pages.locator("[data-sheet]")).toHaveCount(1);
    await expect(page.getByRole("button", { name: "11 x 17" })).toHaveCount(0);

    // Print opens the browser's print window, where only the pages show.
    await page.evaluate(() => {
      (window as unknown as { printed: number }).printed = 0;
      window.print = () => void (window as unknown as { printed: number }).printed++;
    });
    await page.getByRole("button", { name: "Print", exact: true }).click();
    expect(await page.evaluate(() => (window as unknown as { printed: number }).printed)).toBe(1);
    await page.emulateMedia({ media: "print" });
    await expect(page.getByRole("heading", { level: 1, name: "Print" })).toBeHidden();
    await expect(page.getByRole("banner")).toBeHidden();
    await expect(pages.locator("[data-sheet]")).toBeVisible();
  });

  test("once a board is picked, My board prints it; another account's game is not found", async ({ page, browser }) => {
    const email = await signIn(page, testEmail("print-mine"));
    const { game, owner } = await seed(email);
    await withDb((db) => db.query(`update users set board_layouts = '{"basketball": "b"}' where id = $1`, [owner]));
    await page.goto(`/games/${game}/print`);
    const mine = page.getByRole("button", { name: "My board (Card grid)" });
    await expect(mine).toHaveAttribute("aria-pressed", "true");
    const pages = page.locator("[data-print-pages]");
    await expect(pages.locator("[data-sheet]")).toHaveCount(1);
    await expect(pages.locator("[data-paper]")).toContainText(/okonkwo/i);
    await page.getByRole("button", { name: "Classic board" }).click();
    await expect(pages.locator("[data-paper]")).toHaveCount(0);

    const other = await browser.newPage();
    await signIn(other, testEmail("print-other"));
    await other.goto(`/games/${game}/print`);
    await expect(other.getByText("This page could not be found.")).toBeVisible();
    await expect(other.locator("[data-print-pages]")).toHaveCount(0);
    await other.close();
  });
});

// The longest rosters still print every player (spec review, Dec 6): a page whose type
// can't shrink enough would cut players off the bottom. Made-up teams, padded with copies.
test("the longest rosters still fit their pages", async ({ page }) => {
  for (const query of [
    "sport=basketball&kind=classic&size=tabloid&roster=35",
    "sport=basketball&kind=classic&size=letter&roster=35",
    "sport=football&kind=classic&size=tabloid&roster=120",
    "sport=football&kind=classic&size=letter&roster=110",
    "sport=football&kind=partner&roster=120",
  ]) {
    await page.goto(`/dev/styleguide/print?${query}`);
    await page.evaluate(() => document.fonts.ready);
    const boxes = page.locator("[data-sheet-content][data-fit-pt]");
    // Fitting runs once the page hydrates, which takes CI's runner several seconds for 240 players.
    await expect(boxes.first()).toBeVisible({ timeout: 20_000 });
    const overflowing = await boxes.evaluateAll((els) => els.filter((e) => e.scrollHeight > e.clientHeight + 1).length);
    expect(overflowing, query).toBe(0);
  }
});

// Tab on the print screen moves focus as anywhere else: the printed football board never takes it
// for Switch (code review, Dec 6).
test("Tab moves focus on a football My board, and the sheets keep their possession", async ({ page }) => {
  await page.goto("/dev/styleguide/print?sport=football&kind=mine&layout=a");
  const shown = () => page.locator("[data-paper] [data-possession]:not([hidden])").evaluateAll((els) => els.map((e) => e.getAttribute("data-possession")));
  await expect.poll(shown).toEqual(["away", "home"]);
  await page.getByRole("button", { name: "Classic board" }).focus();
  await page.keyboard.press("Tab");
  await expect(page.getByRole("button", { name: "Partner sheet" })).toBeFocused();
  expect(await shown()).toEqual(["away", "home"]);
});
