import { expect, test } from "@playwright/test";
import pg from "pg";
import { NO_DATABASE, hasDatabase, signIn, testEmail } from "./helpers";

// Print (SPEC, Print and Sharing; Jed, Dec 6) against the test database: the
// Print link on a scheduled game opens its print page, which offers the board in
// the view last used (Jed, Dec 22: Letter, landscape, always one page a team)
// and the partner sheet; Print opens the print window, and only the pages print. Another account's game is not found. Every name is made up.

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

  test("Games' Print opens the game's print page: the board, the partner sheet, and only the pages print", async ({ page }) => {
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

    // Two choices, Letter only: the board in Boxes until they switch, a page a team.
    await expect(page.getByRole("button", { name: "My board (Boxes)" })).toHaveAttribute("aria-pressed", "true");
    await expect(page.getByRole("button", { name: /Classic|11 x 17|8\.5 x 11/ })).toHaveCount(0);
    const pages = page.locator("[data-print-pages]");
    await expect(pages.locator("[data-sheet]")).toHaveCount(2);
    await expect(pages).toContainText(/okonkwo/i);
    await expect(pages).toContainText(/quintanilla/i);
    await expect(pages).toContainText("Made with StatCast · thestatcast.com");

    // The partner sheet: one page.
    await page.getByRole("button", { name: "Partner sheet" }).click();
    await expect(pages.locator("[data-sheet]")).toHaveCount(1);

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

  test("a roster with no stats uses the page, not a quarter of it", async ({ page }) => {
    const email = await signIn(page, testEmail("print-bare"));
    const { game, owner } = await seed(email);
    await withDb(async (db) => {
      await db.query("update roster_players set season_lines = '{}' where owner_id = $1", [owner]);
      await db.query('update users set board_layouts = \'{"basketball": "rows"}\' where id = $1', [owner]);
    });
    await page.goto(`/games/${game}/print`);
    await expect(page.locator("[data-sheet-content][data-fit-pt]").first()).toBeVisible({ timeout: 20_000 });
    const across = await page
      .locator("[data-print-player]")
      .evaluateAll((rows) => rows.map((row) => row.querySelector(".pp-who")!.getBoundingClientRect().width / row.getBoundingClientRect().width));
    expect(Math.min(...across)).toBeGreaterThan(0.9);
  });

  test("a long hyphenated name stays out of the numbers beside it", async ({ page }) => {
    const email = await signIn(page, testEmail("print-long"));
    const { game, owner } = await seed(email);
    await withDb(async (db) => {
      await db.query("update roster_players set last_name = 'O''Shaughnessy-Vandermeer' where owner_id = $1 and jersey in ('3', '4')", [owner]);
      await db.query('update users set board_layouts = \'{"basketball": "rows"}\' where id = $1', [owner]);
    });
    await page.goto(`/games/${game}/print`);
    await expect(page.locator("[data-sheet-content][data-fit-pt]").first()).toBeVisible({ timeout: 20_000 });
    const over = await page.locator("[data-print-pages] [data-print-player]").evaluateAll((players) =>
      players.flatMap((player) => {
        const [name, stats] = [player.querySelector("h4")!, player.querySelector(".pp-stats")!];
        const words = document.createRange();
        words.selectNodeContents(name);
        return words.getBoundingClientRect().right > stats.getBoundingClientRect().left ? [name.textContent] : [];
      }),
    );
    expect(over).toEqual([]);
  });

  test("prints the view and order last used, and a removed board as Boxes; another account's game is not found", async ({ page, browser }) => {
    const email = await signIn(page, testEmail("print-mine"));
    const { game, owner } = await seed(email);
    const saved = (layouts: object) => withDb((db) => db.query("update users set board_layouts = $2 where id = $1", [owner, JSON.stringify(layouts)]));
    await saved({ basketball: "b" });
    await page.goto(`/games/${game}/print`);
    await expect(page.getByRole("button", { name: "My board (Boxes)" })).toHaveAttribute("aria-pressed", "true");

    await saved({ basketball: "rows" });
    await withDb((db) =>
      db.query(
        `insert into board_orders (game_id, roster_id, owner_id, sections)
         select id, away_roster_id, owner_id, '{"start": [], "bench": ["bench:quintanilla|22", "bench:achterberg|3"]}' from called_games where id = $1`,
        [game],
      ),
    );
    await page.goto(`/games/${game}/print`);
    await expect(page.getByRole("button", { name: "My board (Rows)" })).toHaveAttribute("aria-pressed", "true");
    const away = page.locator("[data-print-pages] [data-sheet]").first().locator("[data-print-player]");
    await expect(away).toHaveText([/quintanilla/i, /achterberg/i]);

    const other = await browser.newPage();
    await signIn(other, testEmail("print-other"));
    await other.goto(`/games/${game}/print`);
    await expect(other.getByRole("heading", { name: "Page not found" })).toBeVisible();
    await expect(other.locator("[data-print-pages]")).toHaveCount(0);
    await other.close();
  });
});

test.describe("with Reduce Motion on", () => {
  test.use({ reducedMotion: "reduce" });
  test("the type is still as big as fits its page", async ({ page }) => {
    await page.goto("/dev/styleguide/print?sport=basketball&kind=mine&layout=boxes");
    const box = page.locator("[data-print-pages] [data-sheet-content][data-fit-pt]").first();
    await expect(box).toBeVisible({ timeout: 20_000 });
    await expect.poll(async () => Number(await box.getAttribute("data-fit-pt"))).toBeGreaterThan(5);
  });
});

// Always one page a team (Jed, Dec 21: "No second page, but landscape"): a page whose type
// can't shrink enough would cut players off the bottom. Made-up teams, the long ones padded with copies.
const PAGES = [
  ...["basketball", "baseball", "football", "volleyball", "ice_hockey"].flatMap((sport) =>
    ["boxes", "rows"].flatMap((layout) => [`sport=${sport}&kind=mine&layout=${layout}`]),
  ),
  "sport=basketball&kind=mine&layout=boxes&roster=35",
  "sport=football&kind=mine&layout=boxes&roster=110",
  "sport=football&kind=mine&layout=rows&roster=110",
  "sport=football&kind=partner&roster=120",
];
// Chrome rounds where small type sits to a whole pixel, which put a table's own line through its numbers.
test("no line runs through the numbers, even in the smallest type", async ({ page }) => {
  for (const query of ["sport=basketball&layout=boxes", "sport=baseball&layout=rows", "sport=football&layout=boxes&roster=110"]) {
    await page.goto(`/dev/styleguide/print?kind=mine&${query}`);
    await expect(page.locator("[data-sheet-content][data-fit-pt]").first()).toBeVisible({ timeout: 20_000 });
    await page.emulateMedia({ media: "print" });
    const struck = await page.locator("[data-print-pages] .pp-stats table").evaluateAll((tables) =>
      tables.flatMap((table) => {
        const line = table.querySelector("thead")!.getBoundingClientRect().bottom;
        const cell = [...table.querySelectorAll("tbody td")].find((td) => td.textContent?.trim());
        if (!cell) return [];
        const words = document.createRange();
        words.selectNodeContents(cell);
        const text = words.getBoundingClientRect();
        return line - text.top > text.height * 0.03 ? [`${cell.textContent}: ${(((line - text.top) / text.height) * 100).toFixed(0)}% under the line`] : [];
      }),
    );
    expect(struck, query).toEqual([]);
    await page.emulateMedia({ media: null });
  }
});

// Safari prints CSS columns as one column, which ran the last players off the bottom of the paper.
test("a browser that prints no columns still prints every player and storyline where the page shows them", async ({ page }) => {
  for (const query of [
    "sport=basketball&kind=mine&layout=rows",
    "sport=soccer&kind=mine",
    "sport=football&kind=mine&layout=rows&roster=110",
    "sport=football&kind=partner&roster=120",
  ]) {
    await page.goto(`/dev/styleguide/print?${query}`);
    await page.evaluate(() => document.fonts.ready);
    await expect(page.locator("[data-sheet-content][data-fit-pt]").first()).toBeVisible({ timeout: 20_000 });
    const places = () =>
      page.locator("[data-print-pages] :is([data-print-player], [data-print-section] h3, li)").evaluateAll((els) =>
        els.map((el) => {
          const r = el.getBoundingClientRect();
          return [el.textContent!.slice(0, 20), Math.round(r.left), Math.round(r.top + scrollY), Math.round(r.width)].join();
        }),
      );
    const before = await places();
    expect(before.length, query).toBeGreaterThan(10);
    // Nor does it keep a heading with what's under it, so they have to be one block.
    const alone = await page
      .locator('[data-print-pages] [data-view="rows"] [data-print-section] h3')
      .evaluateAll((els) =>
        els.filter((h3) => !h3.parentElement!.matches(".pp-lead") || getComputedStyle(h3.parentElement!).breakInside !== "avoid").map((h3) => h3.textContent),
      );
    expect(alone, query).toEqual([]);
    await page.addStyleTag({ content: "[data-sheet] * { columns: auto !important; }" });
    expect(await places(), query).toEqual(before);
  }
});

test("every sport and the longest rosters fit their pages, with every storyline", async ({ page }) => {
  test.setTimeout(180_000);
  for (const query of PAGES) {
    await page.goto(`/dev/styleguide/print?${query}`);
    await page.evaluate(() => document.fonts.ready);
    const boxes = page.locator("[data-sheet-content][data-fit-pt]");
    // Fitting runs once the page hydrates, which takes CI's runner several seconds for 240 players.
    await expect(boxes.first()).toBeVisible({ timeout: 20_000 });
    const overflowing = await boxes.evaluateAll((els) =>
      els
        .map((e) => ({ pt: (e as HTMLElement).dataset.fitPt, down: e.scrollHeight - e.clientHeight, across: e.scrollWidth - e.clientWidth }))
        .filter((e) => e.down > 1 || e.across > 1),
    );
    expect(overflowing, query).toEqual([]);
    if (query.includes("kind=mine")) {
      await expect(page.locator("[data-print-pages] [data-sheet]"), query).toHaveCount(2);
      const stories = await page.locator("[data-print-pages] ol[data-print-stories]").evaluateAll((els) => els.map((el) => el.children.length));
      expect(stories[0], query).toBeGreaterThanOrEqual(6);
      expect(stories[1], query).toBe(stories[0]);
    }
  }
});
