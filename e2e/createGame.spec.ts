import { readFileSync } from "node:fs";
import { expect, test, type Page } from "@playwright/test";
import pg from "pg";
import { NO_DATABASE, hasDatabase, sideScroll, signIn, smallText, testEmail } from "./helpers";

// Create Game (SPEC, Create Game; Jed, Dec 2) against the test database: the
// team lines and their suggestions, the same-sport rule and its warning, the
// neutral site button, "Same or similar names" and a pick, Schedule, Start
// game's placeholder, and "Upload a new team" through Teams and back (the
// upload engine's answer faked with page.route, as in teams.spec.ts). Every
// name is made up.

async function withDb<T>(fn: (db: pg.Client) => Promise<T>): Promise<T> {
  const db = new pg.Client({ connectionString: process.env.DATABASE_URL });
  await db.connect();
  try {
    return await fn(db);
  } finally {
    await db.end();
  }
}

type Player = { jersey: string; first: string; last: string; lines: string[] };
type Seed = { school: string; mascot: string; sport: string; players: Player[] };

const MARINERS: Seed = {
  school: "Harbor Point",
  mascot: "Mariners",
  sport: "basketball",
  players: [
    { jersey: "4", first: "Jeremiah", last: "Smith", lines: ["GP 10, FGA 150, REB 61, AST 34"] },
    { jersey: "2", first: "Andre", last: "Whitcombe", lines: [] },
  ],
};
const LIONS: Seed = {
  school: "Linden Grove",
  mascot: "Lions",
  sport: "basketball",
  players: [
    { jersey: "22", first: "Caleb", last: "Smith", lines: ["GP 10, FGA 20, REB 12"] },
    { jersey: "24", first: "Bryce", last: "Halvorsen", lines: [] },
  ],
};
const LAKERS: Seed = { school: "Lakeview", mascot: "Lakers", sport: "football", players: [{ jersey: "7", first: "Owen", last: "Harrow", lines: [] }] };

/** Gives the account these teams and players. Team ids by school, player ids by "First Last". */
async function seed(email: string, teams: Seed[]): Promise<{ teams: Record<string, string>; players: Record<string, string> }> {
  return withDb(async (db) => {
    const {
      rows: [{ id: owner }],
    } = await db.query("select id from users where email = $1", [email]);
    const ids = { teams: {} as Record<string, string>, players: {} as Record<string, string> };
    for (const t of teams) {
      const {
        rows: [{ id }],
      } = await db.query("insert into rosters (owner_id, school, mascot, sport, season, roster_key) values ($1, $2, $3, $4, '2026-27', $5) returning id", [
        owner,
        t.school,
        t.mascot,
        t.sport,
        `${t.school.toLowerCase()}|${t.sport}`,
      ]);
      ids.teams[t.school] = id;
      for (const [i, p] of t.players.entries()) {
        const {
          rows: [{ id: playerId }],
        } = await db.query(
          "insert into roster_players (roster_id, owner_id, sort_order, jersey, first_name, last_name, season_lines) values ($1, $2, $3, $4, $5, $6, $7) returning id",
          [id, owner, i, p.jersey, p.first, p.last, p.lines],
        );
        ids.players[`${p.first} ${p.last}`] = playerId;
      }
    }
    return ids;
  });
}

const line = (page: Page, label: string) => page.getByRole("combobox", { name: label, exact: true });

/** Picks a team in a line by typing part of its name. */
async function pick(page: Page, label: string, typed: string, name: string) {
  await line(page, label).click();
  await line(page, label).fill(typed);
  await page.getByRole("option", { name: new RegExp(name) }).click();
  await expect(line(page, label)).toHaveValue(name);
}

/** Tomorrow's date where the browser is, as a date input takes it. */
function tomorrow(): string {
  const at = new Date(Date.now() + 24 * 60 * 60 * 1000);
  return `${at.getFullYear()}-${String(at.getMonth() + 1).padStart(2, "0")}-${String(at.getDate()).padStart(2, "0")}`;
}

test.describe("Create Game", () => {
  test.skip(!hasDatabase(), NO_DATABASE);

  test("pick two teams, see the shared name, pick who opens, mark it neutral and schedule it", async ({ page }) => {
    const email = await signIn(page, testEmail("create-game"));
    const ids = await seed(email, [MARINERS, LIONS, LAKERS]);
    await page.getByRole("banner").getByRole("link", { name: "Create game" }).click();
    await expect(page.getByRole("heading", { level: 1, name: "Create game" })).toBeVisible();

    // Nothing to do yet but pick teams.
    await expect(page.getByRole("button", { name: "Schedule game" })).toHaveCount(0);

    await pick(page, "Home", "harbor", "Harbor Point Mariners");
    // The other line offers only basketball until something is typed, and always Add a team last.
    await line(page, "Away").click();
    await expect(page.getByRole("listbox", { name: "Away suggestions" }).getByRole("option")).toHaveText([
      "Linden Grove LionsBasketball, 2026-27",
      "Add a team",
    ]);
    await page.getByRole("option", { name: /Linden Grove Lions/ }).click();

    // Both picked: the two buttons, and no Mic check (Jed, Dec 6).
    await expect(page.getByRole("button", { name: "Schedule game" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Start game now" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Mic check" })).toHaveCount(0);

    // Same or similar names: the Smiths, the one with better stats first, both opening until one is picked (Jed, Dec 3).
    const names = page.getByRole("radiogroup", { name: "Who opens on “Smith”" });
    // The two teams' players load after the picks; the local test database can take a few seconds.
    await expect(names.getByRole("radio")).toHaveCount(2, { timeout: 15_000 });
    await expect(names.getByRole("radio").first()).toContainText("Jeremiah Smith");
    await expect(names.getByText("Both open until you pick one.")).toBeVisible();
    await expect(names.getByRole("radio", { name: /Jeremiah Smith/ })).toHaveAttribute("aria-checked", "false");
    await names.getByRole("radio", { name: /Caleb Smith/ }).click();
    await expect(names.getByRole("radio", { name: /Caleb Smith/ })).toHaveAttribute("aria-checked", "true");
    await expect(names.getByRole("radio", { name: /Jeremiah Smith/ })).toHaveAttribute("aria-checked", "false");
    await expect(names.getByText("Both open until you pick one.")).toHaveCount(0);

    // Neutral site: the lines become Team 1 and Team 2.
    await page.getByRole("button", { name: "Neutral site" }).click();
    await expect(page.getByRole("button", { name: "Neutral site" })).toHaveAttribute("aria-pressed", "true");
    await expect(line(page, "Team 1")).toHaveValue("Harbor Point Mariners");
    await expect(line(page, "Team 2")).toHaveValue("Linden Grove Lions");

    // The date and time are right there; no second step (Jed, Dec 30).
    await page.getByLabel("Date").fill(tomorrow());
    await page.getByLabel("Start time").fill("19:00");
    await page.getByRole("button", { name: "Schedule game" }).click();

    await expect(page).toHaveURL(/\/games\?scheduled=/);
    await expect(page.getByRole("status").filter({ hasText: /Scheduled for \w{3}, \w{3} \d{1,2}, 7:00 PM/ })).toBeVisible();

    const saved = await withDb(async (db) => {
      const { rows } = await db.query(
        "select status, home_roster_id, away_roster_id, neutral_site, name_picks, time_zone, game_date::text from called_games where home_roster_id = $1",
        [ids.teams["Harbor Point"]],
      );
      return rows;
    });
    expect(saved).toEqual([
      {
        status: "draft",
        home_roster_id: ids.teams["Harbor Point"],
        away_roster_id: ids.teams["Linden Grove"],
        neutral_site: true,
        name_picks: [ids.players["Caleb Smith"]],
        time_zone: expect.any(String),
        game_date: tomorrow(),
      },
    ]);
  });

  test("a team typed and left is picked when only one fits, and the line says what to do when none or several do", async ({ page }) => {
    const email = await signIn(page, testEmail("typed"));
    const trees = ["Alder", "Birch", "Cedar", "Dogwood", "Elm", "Fir", "Ginkgo", "Hazel"].map((school) => ({
      school,
      mascot: "Trees",
      sport: "basketball",
      players: [],
    }));
    await seed(email, [MARINERS, ...trees]);
    await page.goto("/games/new");
    const home = page.getByRole("combobox", { name: "Home" });
    const away = page.getByRole("combobox", { name: "Away" });

    // The arrow keys keep the highlighted team in sight.
    await home.focus();
    for (let i = 0; i < 7; i++) {
      await page.keyboard.press("ArrowDown");
      const seen = await page.getByRole("option", { selected: true }).evaluate((option) => {
        const list = option.closest("ul")!;
        const [a, b] = [option.getBoundingClientRect(), list.getBoundingClientRect()];
        const add = list.lastElementChild!.getBoundingClientRect();
        return a.top >= b.top - 1 && (option === list.lastElementChild || a.bottom <= add.top + 1);
      });
      expect(seen, `down ${i + 1}`).toBe(true);
    }

    // Several fit: said, and what was typed is still there to finish.
    await home.fill("trees");
    await page.keyboard.press("Tab");
    await expect(page.getByText("8 teams match “trees”. Pick one from the list.")).toBeVisible();
    await home.click();
    await expect(home).toHaveValue("trees");
    await expect(page.getByRole("option", { name: /Hazel Trees/ })).toBeAttached();
    // One fits: it's in.
    await home.fill("harbor");
    await page.keyboard.press("Tab");
    await expect(home).toHaveValue("Harbor Point Mariners");
    // None fits.
    await away.fill("Nowhere High");
    await page.getByRole("heading", { name: "Create game" }).click();
    await expect(page.getByText("No team matches “Nowhere High”. Check the spelling, or pick Add a team in the list.")).toBeVisible();
    // The whole name typed, then a click somewhere else.
    await away.fill("Elm Trees");
    await page.getByRole("heading", { name: "Create game" }).click();
    await expect(away).toHaveValue("Elm Trees");
    await expect(page.getByRole("button", { name: "Start game" })).toBeEnabled();
  });

  test("a team from another sport gets a warning, and Start game opens the live screen", async ({ page }) => {
    const email = await signIn(page, testEmail("create-game-start"));
    await seed(email, [MARINERS, LAKERS]);
    await page.goto("/games/new");
    await pick(page, "Home", "harbor", "Harbor Point Mariners");
    await pick(page, "Away", "lake", "Lakeview Lakers");
    await expect(page.getByText("Different sport from Home (Basketball).")).toBeVisible();
    // No shared names, so no list at all.
    await expect(page.getByRole("heading", { name: "Same or similar names" })).toHaveCount(0);

    await page.getByRole("button", { name: "Start game now" }).click();
    // The home team's sport decides the board, which just opens (Jed, Dec 22).
    await expect(page).toHaveURL(/\/games\/[0-9a-f-]+\/live$/);
    await expect(page.locator("[data-live-board] [data-view=boxes]").first()).toBeVisible();
  });

  test("a color picked for a team with none is on the live board, even when Start game comes right after it", async ({ page }) => {
    const email = await signIn(page, testEmail("create-game-color"));
    const ids = await seed(email, [MARINERS, LIONS]);
    await withDb((db) => db.query("update rosters set primary_color = null where id = $1", [ids.teams["Harbor Point"]]));
    await page.route("**/api/teams/*", async (route) => {
      if (route.request().method() === "PATCH") await new Promise((done) => setTimeout(done, 1200));
      await route.continue();
    });
    await page.goto(`/games/new?home=${ids.teams["Harbor Point"]}&away=${Object.values(ids.teams).find((id) => id !== ids.teams["Harbor Point"])}`);
    const color = page.getByLabel("Harbor Point color", { exact: true });
    // Backing out of the picker leaves it on the gray it opened with, which isn't a pick.
    await color.fill("#4a5563");
    await expect(page.getByText("#4A5563")).toHaveCount(0);
    await color.fill("#0b6e4f");
    await page.getByRole("button", { name: "Start game now", exact: true }).click();
    await expect(page).toHaveURL(/\/live$/, { timeout: 20_000 });
    const saved = await withDb((db) => db.query("select primary_color from rosters where id = $1", [ids.teams["Harbor Point"]]));
    expect(saved.rows[0].primary_color).toBe("#0b6e4f");
  });

  test("Start game keeps the pick of who opens on a shared name", async ({ page }) => {
    // Start used to drop the pick (fixed with storylines, Dec 4).
    const email = await signIn(page, testEmail("create-game-start-pick"));
    const ids = await seed(email, [MARINERS, LIONS]);
    await page.goto("/games/new");
    await pick(page, "Home", "harbor", "Harbor Point Mariners");
    await pick(page, "Away", "linden", "Linden Grove Lions");
    const names = page.getByRole("radiogroup", { name: "Who opens on “Smith”" });
    await expect(names.getByRole("radio")).toHaveCount(2, { timeout: 15_000 });
    await names.getByRole("radio", { name: /Caleb Smith/ }).click();
    await page.getByRole("button", { name: "Start game now" }).click();
    await expect(page).toHaveURL(/\/games\/[0-9a-f-]+\/live$/);
    const picks = await withDb(async (db) => {
      const { rows } = await db.query("select name_picks from called_games where home_roster_id = $1", [ids.teams["Harbor Point"]]);
      return rows.map((row) => row.name_picks);
    });
    expect(picks).toEqual([[ids.players["Caleb Smith"]]]);
  });

  test("a second team is added right here, in the line that's missing one (Jed, Dec 30)", async ({ page }) => {
    const email = await signIn(page, testEmail("create-game-upload"));
    await seed(email, [MARINERS]);
    await page.goto("/games/new");
    // The only team is already in, and with nothing to pick for the other the page says what's missing.
    await expect(line(page, "Home")).toHaveValue("Harbor Point Mariners");
    const add = page.getByRole("region", { name: "Add a team" });
    await expect(add.getByText("Add the other team to start.")).toBeVisible();
    await expect(page.getByRole("button", { name: "Schedule game" })).toHaveCount(0);
    await page.route("**/api/uploads/read", (route) =>
      route.fulfill({
        json: {
          files: [
            {
              index: 0,
              ok: true,
              source: "pdf",
              kinds: ["roster"],
              team: { school: "Bayside", mascot: "Gulls", level: null, sport: "Basketball", sportCode: "basketball", season: "2026-27", color: "#003594" },
              otherTeams: [],
              players: [{ number: "9", first: "Marcus", last: "Tobin", position: "G", grade: "", height: "", weight: "", pronunciation: null, unsure: false }],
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

    await expect(line(page, "Away")).toHaveValue("Bayside Gulls", { timeout: 15_000 });
    await expect(page).toHaveURL(/\/games\/new/);
    await expect(line(page, "Home")).toHaveValue("Harbor Point Mariners");
    await expect(page.getByRole("button", { name: "Schedule game" })).toBeVisible();
  });

  test("one of two teams saved, then the other's file dropped again or not at all: the saved one is on the list (code review, Dec 30)", async ({ page }) => {
    const email = await signIn(page, testEmail("create-game-half-upload"));
    await seed(email, [MARINERS]);
    await page.goto("/games/new");
    const person = (number: string, first: string, last: string, team?: number) => ({
      number,
      first,
      last,
      position: "G",
      grade: "",
      height: "",
      weight: "",
      pronunciation: null,
      unsure: false,
      ...(team ? { team } : {}),
    });
    const both = {
      index: 0,
      ok: true,
      source: "pdf",
      kinds: ["roster"],
      team: { school: "Bayside", mascot: "Gulls", level: null, sport: "Basketball", sportCode: "basketball", season: "2026-27", color: "#003594" },
      otherTeams: [{ school: "Ashford", mascot: "Bears", level: null, color: null }],
      players: [person("9", "Marcus", "Tobin"), person("4", "Owen", "Harrow", 1)],
      stats: [],
      schedule: [],
    };
    let answer: unknown = { files: [both], problems: [] };
    await page.route("**/api/uploads/read", (route) => route.fulfill({ json: answer }));
    const drop = async () => {
      await expect(page.getByRole("button", { name: "Choose files" })).toBeEnabled();
      await page
        .locator('input[type="file"]')
        .setInputFiles({ name: "roster.pdf", mimeType: "application/pdf", buffer: readFileSync("test/fixtures/uploads/hs-football-roster.pdf") });
    };
    await drop();
    await page.getByRole("button", { name: "Bayside Gulls 1 player" }).click();
    // The second one's save doesn't work, and the next file isn't a roster.
    await page.route("**/api/onboarding/first-team", (route) => route.fulfill({ status: 500, json: { error: "That didn't save. Try again in a moment." } }));
    await page.getByRole("button", { name: "Add that team too" }).click();
    await page
      .getByRole("button", { name: "Not now" })
      .or(page.getByRole("button", { name: /^Continue|^Save|^Looks right|^Build/ }))
      .first()
      .click();
    await expect(page.getByRole("alert").filter({ hasText: "That didn't save." })).toBeVisible();
    answer = { files: [{ index: 0, ok: false, source: "pdf", code: "nothing_found" }], problems: [] };
    await drop();
    await expect(page.getByRole("alert").filter({ hasText: "We couldn't find a roster in that file." })).toBeVisible();
    await expect(page.getByRole("button", { name: "Cancel" })).toHaveCount(0);
    await page.getByRole("button", { name: "Done" }).click();
    await expect(line(page, "Away")).toHaveValue("Bayside Gulls", { timeout: 15_000 });
    await expect(page.getByRole("button", { name: "Schedule game" })).toBeVisible();
  });

  test("a team picked by hand while a file is still being read stays, and the file's team joins the list (code review, Dec 30)", async ({ page }) => {
    const email = await signIn(page, testEmail("create-game-late-upload"));
    await seed(email, [MARINERS, LIONS]);
    let answer = () => {};
    const held = new Promise<void>((done) => (answer = done));
    await page.route("**/api/uploads/read", async (route) => {
      await held;
      await route.fulfill({
        json: {
          files: [
            {
              index: 0,
              ok: true,
              source: "pdf",
              kinds: ["roster"],
              team: { school: "Bayside", mascot: "Gulls", level: null, sport: "Basketball", sportCode: "basketball", season: "2026-27", color: "#003594" },
              otherTeams: [],
              players: [{ number: "9", first: "Marcus", last: "Tobin", position: "G", grade: "", height: "", weight: "", pronunciation: null, unsure: false }],
              stats: [],
              schedule: [],
            },
          ],
          problems: [],
        },
      });
    });
    await page.goto("/games/new");
    await pick(page, "Home", "harbor", "Harbor Point Mariners");
    await expect(page.getByRole("button", { name: "Choose files" })).toBeEnabled();
    await page.locator('input[type="file"]').setInputFiles({
      name: "roster.pdf",
      mimeType: "application/pdf",
      buffer: readFileSync("test/fixtures/uploads/hs-football-roster.pdf"),
    });
    await expect(page.getByRole("button", { name: "Choose files" })).toHaveCount(0);
    await pick(page, "Away", "linden", "Linden Grove Lions");
    answer();
    // The box goes once the team is made.
    await expect(page.getByRole("region", { name: "Add a team" })).toHaveCount(0, { timeout: 15_000 });
    await expect(line(page, "Away")).toHaveValue("Linden Grove Lions");
    await line(page, "Away").fill("bayside");
    await expect(page.getByRole("option", { name: /Bayside Gulls/ })).toBeVisible();
  });

  test("an edited game asks before Back drops it, and before it starts with its date box emptied (code review, Dec 30)", async ({ page }) => {
    const email = await signIn(page, testEmail("create-game-leave"));
    const ids = await seed(email, [MARINERS, LIONS]);
    const game = await withDb(async (db) => {
      const { rows } = await db.query(
        `insert into called_games (owner_id, home_roster_id, away_roster_id, status, sport, started_at, starts_at, time_zone, game_date)
         select owner_id, id, $2, 'draft', sport, null, now() + interval '4 days', 'America/New_York', (now() + interval '4 days')::date from rosters where id = $1 returning id`,
        [ids.teams["Harbor Point"], ids.teams["Linden Grove"]],
      );
      return rows[0].id as string;
    });
    await page.goto("/games");
    await page.getByRole("link", { name: /^Edit / }).click();
    await expect(page.getByRole("heading", { name: "Edit game" })).toBeVisible();
    await page.getByLabel("Start time").fill("18:15");
    await expect(page.getByText("Not saved yet")).toBeVisible();

    const asked: string[] = [];
    let leave = false;
    page.on("dialog", (dialog) => {
      asked.push(dialog.message());
      return leave ? dialog.accept() : dialog.dismiss();
    });
    await page.evaluate(() => history.back());
    await expect.poll(() => asked.length).toBe(1);
    expect(asked[0]).toContain("aren't saved");
    await expect(page.getByLabel("Start time")).toHaveValue("18:15");
    await expect(page).toHaveURL(/\/games\/new\?game=/);

    await page.getByLabel("Date").fill("");
    await page.getByRole("button", { name: "Start game", exact: true }).click();
    await expect(page.getByText(/^This game is .*Start it now\?$/)).toBeVisible();
    const status = await withDb((db) => db.query("select status from called_games where id = $1", [game]));
    expect(status.rows[0].status).toBe("draft");

    leave = true;
    await page.evaluate(() => history.back());
    await expect(page).toHaveURL(/\/games$/);
  });

  test("Add a team on Teams opens the drop box and Cancel closes it", async ({ page }) => {
    const email = await signIn(page, testEmail("create-team"));
    await seed(email, [MARINERS]);
    await page.goto("/teams");
    await page.getByRole("button", { name: "Add a team" }).click();
    await expect(page.getByRole("button", { name: "Choose files" })).toBeVisible();
    await expect(page.getByText("No teams yet")).toHaveCount(0);
    await page.getByRole("button", { name: "Cancel" }).click();
    await expect(page.getByRole("button", { name: "Choose files" })).toHaveCount(0);
  });

  for (const [width, height] of [
    [1280, 800],
    [1440, 900],
  ] as const) {
    test(`no text under 18px and no side scroll at ${width}x${height}`, async ({ page }) => {
      await page.setViewportSize({ width, height });
      const email = await signIn(page, testEmail(`create-game-size-${width}`));
      await seed(email, [MARINERS, LIONS]);
      await page.goto("/games/new");
      await pick(page, "Home", "harbor", "Harbor Point Mariners");
      await pick(page, "Away", "linden", "Linden Grove Lions");
      await expect(page.getByRole("button", { name: "Schedule game" })).toBeVisible();
      await expect(page.getByRole("heading", { name: "Same or similar names" })).toBeVisible();
      expect(await smallText(page)).toEqual([]);
      expect(await sideScroll(page)).toBeLessThanOrEqual(0);
    });
  }
});
