import { readFileSync } from "node:fs";
import { expect, test, type Page } from "@playwright/test";
import pg from "pg";
import { NO_DATABASE, hasDatabase, sideScroll, signIn, smallText, testEmail } from "./helpers";

// A team's own page (SPEC, "Individual Team Section"; Jed, Dec 1) against the
// test database: thin one-line rows, edits in place with undo and redo, Add
// player, Add pronunciation, Delete, and an upload asking new roster or
// add-on (the upload engine's answer faked with page.route). Every name is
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

/** Gives the account Lakeview with Marcus Okafor (pronunciation, storyline, stats) and the two Harrows (both #7). */
async function seedTeam(email: string): Promise<string> {
  return withDb(async (db) => {
    const {
      rows: [{ id: owner }],
    } = await db.query("select id from users where email = $1", [email]);
    const {
      rows: [{ id: team }],
    } = await db.query(
      "insert into rosters (owner_id, school, mascot, sport, season, roster_key) values ($1, 'Lakeview', 'Lakers', 'football', '2026-27', 'lakeview|football|||2026-27') returning id",
      [owner],
    );
    const players: [string, string, string, string, string[], string[], string[]][] = [
      ["0", "Marcus", "Okafor", "QB", ["oh-KAH-for"], ["Three-year starter"], ["Passing: YDS 1,412, TD 14, INT 3, CMP 98, ATT 160, LNG 72"]],
      ["7", "Owen", "Harrow", "TE", [], [], []],
      ["7", "Wesley", "Harrow", "OL", [], [], []],
    ];
    for (const [i, [jersey, first, last, position, pron, facts, lines]] of players.entries()) {
      await db.query(
        "insert into roster_players (roster_id, owner_id, sort_order, jersey, first_name, last_name, position, grade, pronunciations, facts, season_lines) values ($1, $2, $3, $4, $5, $6, $7, 'Sr.', $8, $9, $10)",
        [team, owner, i, jersey, first, last, position, pron, facts, lines],
      );
    }
    return team;
  });
}

const playerRow = (page: Page, name: string) => page.getByRole("row").filter({ hasText: name });

/** Drops the made-up roster PDF, once the upload row is ready (it's off until the page has loaded). */
async function dropRoster(page: Page) {
  await expect(page.getByRole("button", { name: "Choose files" })).toBeEnabled();
  await page
    .locator('input[type="file"]')
    .setInputFiles({ name: "roster.pdf", mimeType: "application/pdf", buffer: readFileSync("test/fixtures/uploads/hs-football-roster.pdf") });
}

/** Every change has saved: the grid is no longer busy. */
const settled = (page: Page) => expect(page.getByRole("region", { name: "Players" })).not.toHaveAttribute("aria-busy", "true");

async function openTeam(page: Page, label: string): Promise<string> {
  const email = await signIn(page, testEmail(label));
  const team = await seedTeam(email);
  await page.goto(`/teams/${team}`);
  await expect(page.getByRole("heading", { level: 1, name: "Lakeview Lakers 2026-27" })).toBeVisible();
  return team;
}

test.describe("a team's page", () => {
  test.skip(!hasDatabase(), NO_DATABASE);

  test("the team's color is picked, changed and taken off here, never guessed", async ({ page }) => {
    const team = await openTeam(page, "team-color");
    const saved = () =>
      withDb(async (db) => (await db.query("select primary_color from rosters where id = $1", [team])).rows[0].primary_color as string | null);
    await expect(page.getByText("No color yet, so the board shows gray")).toBeVisible();
    await page.getByLabel("Team color", { exact: true }).fill("#0b6e4f");
    await expect(page.getByText("#0B6E4F")).toBeVisible();
    await expect.poll(saved).toBe("#0b6e4f");
    await page.reload();
    await page.getByRole("button", { name: "Remove team color" }).click();
    await expect.poll(saved).toBeNull();
    await expect(page.getByText("No color yet, so the board shows gray")).toBeVisible();
  });

  test("nothing is cut off: every stat reads whole without a click, and shared numbers are noted above (Jed, Dec 30)", async ({ page }) => {
    await openTeam(page, "team-look");
    await expect(page.getByRole("list", { name: "Worth a look" })).toContainText("Two players wear #7.");
    const stats = playerRow(page, "Marcus Okafor").getByText("Passing: YDS 1,412, TD 14, INT 3, CMP 98, ATT 160, LNG 72");
    await expect(stats).toBeVisible();
    // On a phone too, where a player is a block.
    for (const width of [1440, 390]) {
      await page.setViewportSize({ width, height: 900 });
      const cut = await page
        .locator("tbody *")
        .evaluateAll((all) => all.filter((el) => getComputedStyle(el).overflowX !== "visible" && el.scrollWidth > el.clientWidth + 1).length);
      expect(cut).toBe(0);
      expect(await sideScroll(page)).toBeLessThanOrEqual(0);
    }
    await page.setViewportSize({ width: 1440, height: 900 });
    // Players on the left; color, coach, storylines and the files' team info on the right.
    const [players, side] = await Promise.all([
      page.getByRole("region", { name: "Players" }).boundingBox(),
      page.getByRole("region", { name: "Team info", exact: true }).boundingBox(),
    ]);
    expect(side!.x).toBeGreaterThan(players!.x + players!.width - 1);
    await page.getByRole("button", { name: "Edit Marcus Okafor's stats" }).click();
    await expect(page.getByRole("textbox", { name: "Stats, one line each" })).toHaveValue("Passing: YDS 1,412, TD 14, INT 3, CMP 98, ATT 160, LNG 72");
    await page.keyboard.press("Escape");
  });

  test("a storyline pasted too long says it was cut, instead of losing its end quietly", async ({ page }) => {
    await openTeam(page, "team-long");
    await page.getByRole("button", { name: "Add a storyline" }).click();
    const line = page.getByRole("textbox", { name: /^Storyline \d+$/ }).last();
    await line.pressSequentially("Short one");
    await expect(page.getByText(/^That's all that fits/)).toHaveCount(0);
    await line.fill("");
    await line.evaluate((el: HTMLTextAreaElement) => {
      el.focus();
      document.execCommand("insertText", false, "Won the district in 2019 and hasn't lost a home game since the new gym opened. ".repeat(3));
    });
    await expect(page.getByText("That's all that fits: 120 characters. Check how it ends.")).toBeVisible();
    expect((await line.inputValue()).length).toBe(120);
  });

  test("the boxes its files had show beside the players, and Remove takes one off (Jed, Dec 30)", async ({ page }) => {
    const team = await openTeam(page, "team-info");
    await expect(page.getByRole("region", { name: "Team info", exact: true })).toContainText("show up here");
    const cards = [
      {
        kind: "quarters",
        title: "Score by quarter",
        side: null,
        lines: [],
        table: {
          cols: ["", "1", "2", "3", "4"],
          rows: [
            ["Us", "82", "104", "67", "71"],
            ["Opp", "31", "48", "39", "42"],
          ],
        },
      },
      { kind: "notes", title: "Team notes", side: null, lines: ["Scored first in 7 of 9"], table: null },
    ];
    await withDb((db) => db.query("update rosters set cards = $2 where id = $1", [team, JSON.stringify(cards)]));
    await page.reload();
    const info = page.getByRole("region", { name: "Team info", exact: true });
    await expect(info).toContainText("104");
    await expect(info).toContainText("Scored first in 7 of 9");
    await info.getByRole("button", { name: /Remove.*Team notes/ }).click();
    await expect(info.getByText("Scored first in 7 of 9")).toHaveCount(0);
    await expect
      .poll(async () =>
        (await withDb((db) => db.query("select cards from rosters where id = $1", [team]))).rows[0].cards.map((card: { title: string }) => card.title),
      )
      .toEqual(["Score by quarter"]);
  });

  test("a double press on Remove takes off one box, not the next one with the same title (code review, Dec 30)", async ({ page }) => {
    const team = await openTeam(page, "team-info-twice");
    const note = (line: string) => ({ kind: "other", title: "Notes", side: null, lines: [line], table: null });
    await withDb((db) => db.query("update rosters set cards = $2 where id = $1", [team, JSON.stringify([note("First box"), note("Second box")])]));
    await page.reload();
    const info = page.getByRole("region", { name: "Team info", exact: true });
    await info.getByRole("button", { name: "Remove Notes" }).first().dblclick();
    await expect(info.getByText("First box")).toHaveCount(0);
    await page.waitForTimeout(500);
    const saved = await withDb((db) => db.query("select cards from rosters where id = $1", [team]));
    expect(saved.rows[0].cards.map((card: { lines: string[] }) => card.lines[0])).toEqual(["Second box"]);
  });

  test("a click edits a cell in place; undo and redo put it back and forward, and it's saved", async ({ page }) => {
    await openTeam(page, "team-edit");
    await page.getByRole("button", { name: "Edit Owen Harrow's year" }).click();
    await page.getByRole("textbox", { name: "Year" }).fill("Jr.");
    await page.keyboard.press("Enter");
    await expect(playerRow(page, "Owen Harrow")).toContainText("Jr.");

    await page.getByRole("button", { name: "Undo" }).click();
    await expect(playerRow(page, "Owen Harrow")).toContainText("Sr.");
    await page.keyboard.press("ControlOrMeta+Shift+KeyZ");
    await expect(playerRow(page, "Owen Harrow")).toContainText("Jr.");
    // Saved: still there after a reload.
    await expect(page.getByRole("button", { name: "Undo" })).toBeEnabled();
    await settled(page);
    await page.reload();
    await expect(playerRow(page, "Owen Harrow")).toContainText("Jr.");

    // Escape puts a cell back without saving.
    await page.getByRole("button", { name: "Edit Owen Harrow's year" }).click();
    await page.getByRole("textbox", { name: "Year" }).fill("Fr.");
    await page.keyboard.press("Escape");
    await expect(playerRow(page, "Owen Harrow")).toContainText("Jr.");
  });

  test("an edit that can't be saved stays open with what was typed and why, beside it", async ({ page }) => {
    const email = testEmail("team-refused");
    await signIn(page, email);
    await page.goto(`/teams/${await seedTeam(email)}`);
    const okafor = playerRow(page, "Okafor");

    // Too long: nothing is sent, and the typing is still there to fix. Escape puts the old number back.
    await okafor.getByRole("button", { name: "Edit Marcus Okafor's number" }).click();
    await page.getByRole("textbox", { name: "Number" }).fill("12345");
    await page.keyboard.press("Enter");
    await expect(okafor.getByRole("alert")).toHaveText("Keep it to 4 characters.");
    await expect(page.getByRole("textbox", { name: "Number" })).toHaveValue("12345");
    await page.keyboard.press("Escape");
    await expect(okafor.getByRole("button", { name: "Edit Marcus Okafor's number" })).toBeFocused();
    await expect(okafor.getByRole("cell").first()).toHaveText("0");

    // The save doesn't come through: the storyline is still there, and saves the next time.
    await page.route("**/players/*", (route) => route.abort("connectionreset"), { times: 1 });
    await okafor.getByRole("button", { name: "Edit Marcus Okafor's storylines" }).click();
    const story = page.getByRole("textbox", { name: "Storylines, one line each" });
    await story.fill("Led the league in rushing");
    await page.keyboard.press("Control+Enter");
    await expect(okafor.getByRole("alert")).toContainText("didn't save");
    await expect(story).toHaveValue("Led the league in rushing");
    await page.keyboard.press("Control+Enter");
    await settled(page);
    await page.reload();
    await expect(okafor).toContainText("Led the league in rushing");
  });

  test("a player who goes by one name can be added from either box", async ({ page }) => {
    const email = testEmail("team-one-name");
    await signIn(page, email);
    await page.goto(`/teams/${await seedTeam(email)}`);
    await page.getByRole("button", { name: "Add player" }).click();
    const form = page.getByRole("form", { name: "Add a player" });
    await form.getByLabel("#").fill("#10");
    await form.getByLabel("First name").fill("Pelé");
    await form.getByRole("button", { name: "Add", exact: true }).click();
    await expect(playerRow(page, "Pelé").getByRole("cell").first()).toHaveText("10");
    // One that can't be added says why beside the boxes, and keeps them.
    await form.getByLabel("Last name").fill("x".repeat(81));
    await form.getByRole("button", { name: "Add", exact: true }).click();
    await expect(form.getByRole("alert")).toHaveText("Keep it to 80 characters.");
    await expect(form.getByLabel("Last name")).toHaveValue("x".repeat(81));
  });

  test("Add pronunciation in one tap, kept for every game", async ({ page }) => {
    await openTeam(page, "team-say");
    await playerRow(page, "Wesley Harrow").getByRole("button", { name: "Add pronunciation" }).click();
    const line = page.getByRole("textbox", { name: "How to say Wesley Harrow" });
    await expect(line).toHaveAttribute("placeholder", "mar-TEE-nez");
    await expect(page.getByText("Syllables with hyphens, the stressed one in capitals.")).toBeVisible();
    await line.fill("HAIR-oh");
    await page.keyboard.press("Enter");
    await settled(page);
    await page.reload();
    await expect(playerRow(page, "Wesley Harrow")).toContainText("HAIR-oh");
  });

  test("Delete, then undo puts the player back where they were; Add player adds one", async ({ page }) => {
    await openTeam(page, "team-delete");
    await page.getByRole("button", { name: "Delete Owen Harrow" }).click();
    await expect(playerRow(page, "Owen Harrow")).toHaveCount(0);
    await page.getByRole("button", { name: "Undo" }).click();
    await expect(playerRow(page, "Owen Harrow")).toHaveCount(1);
    await settled(page);
    await page.reload();
    await expect(page.locator("tbody tr").nth(1)).toContainText("Owen Harrow");

    await page.getByRole("button", { name: "Add player" }).click();
    await page.getByRole("textbox", { name: "#" }).fill("44");
    await page.getByRole("textbox", { name: "First name" }).fill("Theo");
    await page.getByRole("textbox", { name: "Last name" }).fill("Marchand");
    await page.getByRole("button", { name: "Add", exact: true }).click();
    await expect(playerRow(page, "Theo Marchand")).toContainText("44");
    await settled(page);
    await page.reload();
    await expect(page.locator("tbody tr").last()).toContainText("Theo Marchand");
  });

  test("a roster dropped on the team asks new roster or add-on; a new roster keeps a returning player's extras", async ({ page }) => {
    await openTeam(page, "team-upload");
    await page.route("**/api/uploads/read", (route) =>
      route.fulfill({
        json: {
          files: [
            {
              index: 0,
              ok: true,
              source: "pdf",
              kinds: ["roster"],
              team: { school: "Lakeview", mascot: "Lakers", level: "varsity", sport: "Football", sportCode: "football", season: "2026-27", color: null },
              otherTeams: [],
              players: [
                { number: "0", first: "Marcus", last: "Okafor", position: "QB", grade: "Sr.", height: "", weight: "", pronunciation: null, unsure: false },
                { number: "22", first: "Isaiah", last: "Ferreira", position: "RB", grade: "Jr.", height: "", weight: "", pronunciation: null, unsure: false },
              ],
              stats: [],
              schedule: [],
            },
          ],
          problems: [],
        },
      }),
    );
    const drop = () => dropRoster(page);

    await drop();
    await expect(page.getByText("Is this a new roster, or players to add to this one?")).toBeVisible();
    await page.getByRole("button", { name: "Add to this roster" }).click();
    await expect(playerRow(page, "Isaiah Ferreira")).toHaveCount(1);
    await expect(playerRow(page, "Owen Harrow")).toHaveCount(1);

    await drop();
    // Who comes off is said before it's done, not after (Dec 30).
    await expect(page.getByText(/A new roster takes off 2 players who aren.t in it: .*Owen Harrow/)).toBeVisible();
    await page.getByRole("button", { name: "New roster" }).click();
    await expect(page.getByRole("list", { name: "Worth a look" })).toContainText("Not in the new roster, so taken off:");
    await expect(playerRow(page, "Owen Harrow")).toHaveCount(0);
    await expect(playerRow(page, "Marcus Okafor")).toContainText("oh-KAH-for");
    await expect(playerRow(page, "Marcus Okafor")).toContainText("Three-year starter");
    await settled(page);
    await page.reload();
    await expect(page.locator("tbody tr")).toHaveCount(2);
  });

  test("a stats sheet with both teams dropped on an empty one offers this team's players, not the visitors listed first (code review, Dec 30)", async ({
    page,
  }) => {
    const id = await openTeam(page, "team-box-score");
    await withDb((db) => db.query("delete from roster_players where roster_id = $1", [id]));
    await page.reload();
    const table = (names: string[], team?: number) => ({
      name: "Rushing",
      scope: "season",
      columns: ["YDS"],
      ...(team ? { team } : {}),
      rows: names.map((name, i) => {
        const [first, last] = name.split(" ");
        return { number: String(i + 3), first, last, date: null, opponent: null, values: ["12"] };
      }),
    });
    await page.route("**/api/uploads/read", (route) =>
      route.fulfill({
        json: {
          files: [
            {
              index: 0,
              ok: true,
              source: "pdf",
              kinds: ["stats"],
              team: { school: "Corliss", mascot: "Comets", level: null, sport: "Football", sportCode: "football", season: "2026-27", color: null },
              otherTeams: [{ school: "Lakeview", mascot: "Lakers", level: null, color: null }],
              players: [],
              stats: [
                table(["Renata Voss", "Dana Bell", "Ines Moreau", "Tess Quill", "Uma Reyes"]),
                table(["Owen Harrow", "Marcus Okafor", "Isaac Long", "Paul Whitlock", "Ravi Tanaka"], 1),
              ],
              schedule: [],
            },
          ],
          problems: [],
        },
      }),
    );
    await dropRoster(page);
    const offered = page.getByRole("list", { name: "Players in the stats" });
    await expect(offered).toContainText("Owen Harrow");
    await expect(offered).not.toContainText("Renata Voss");
    await page.getByRole("button", { name: "Use these players" }).click();
    await expect(page.getByRole("button", { name: /Harrow/ }).first()).toBeVisible({ timeout: 15_000 });
    await expect(page.getByText("Voss")).toHaveCount(0);
  });

  test("reads a real (made-up) roster PDF onto the team", async ({ page }) => {
    test.skip(process.env.UPLOAD_E2E_LIVE !== "1", "Set UPLOAD_E2E_LIVE=1 to read for real (spends a few cents through OpenRouter).");
    test.setTimeout(120_000);
    await openTeam(page, "team-live");
    await dropRoster(page);
    await expect(page.getByText("Is this a new roster, or players to add to this one?")).toBeVisible({ timeout: 90_000 });
    await page.getByRole("button", { name: "New roster" }).click();
    await expect(page.locator("tbody tr")).toHaveCount(12, { timeout: 30_000 });
    await expect(page.getByRole("list", { name: "Worth a look" })).toContainText("Two players wear #7.");
  });

  test("another account's team is not found, and none of it shows", async ({ page, browser }) => {
    const team = await openTeam(page, "team-owner");
    const stranger = await browser.newPage();
    await signIn(stranger, testEmail("team-stranger"));
    // The page streams, so the status stays 200; what shows is the not-found page.
    await stranger.goto(`/teams/${team}`);
    await expect(stranger.getByRole("heading", { name: "Page not found" })).toBeVisible();
    await expect(stranger.getByText("Lakeview")).toHaveCount(0);
    await expect(stranger.getByText("Okafor")).toHaveCount(0);
    await stranger.close();
  });

  for (const [width, height] of [
    [1280, 800],
    [1440, 900],
  ] as const) {
    test(`no text under 18px and no side scroll at ${width}x${height}`, async ({ page }) => {
      await page.setViewportSize({ width, height });
      await openTeam(page, `team-size-${width}`);
      expect(await smallText(page)).toEqual([]);
      expect(await sideScroll(page)).toBeLessThanOrEqual(0);
    });
  }
});
