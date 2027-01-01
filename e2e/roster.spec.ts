import { readFileSync } from "node:fs";
import { expect, test, type Page } from "@playwright/test";
import pg from "pg";
import { NO_DATABASE, hasDatabase, passWelcome, sideScroll, signIn, smallText, testEmail } from "./helpers";

// Onboarding screen 3 (SPEC, User Onboarding; Jed, Dec 1): drop a roster and
// the first board builds itself. The upload engine's answer is faked here
// (page.route), so no AI key is needed and nothing real is read; the team is
// saved for real, through /api/onboarding/first-team, to the test database.
// Every name is made up.

const roster = (extra: Record<string, unknown> = {}) => ({
  index: 0,
  ok: true,
  source: "pdf",
  kinds: ["roster", "stats"],
  team: { school: "Lakeview", mascot: "Lakers", level: "varsity", sport: "Football", sportCode: "football", season: "2026-27", color: "#1d4e89", ...extra },
  otherTeams: [] as unknown[],
  players: [
    { number: "0", first: "Marcus", last: "Okafor", position: "QB, DB", grade: "Sr.", height: "6'1\"", weight: "185", pronunciation: null, unsure: false },
    { number: "7", first: "Owen", last: "Harrow", position: "TE", grade: "Sr.", height: "6'3\"", weight: "220", pronunciation: null, unsure: false },
    { number: "7", first: "Wesley", last: "Harrow", position: "OL", grade: "Fr.", height: "6'2\"", weight: "245", pronunciation: null, unsure: false },
  ],
  stats: [{ name: "Passing", columns: ["YDS", "TD"], rows: [{ number: "0", first: "Marcus", last: "Okafor", values: ["1,412", "14"] }] }],
  schedule: [],
});

/** Answers the upload engine's route with `files` (after a short wait, like a real read). */
async function fakeRead(page: Page, files: unknown[], delayMs = 300) {
  await page.route("**/api/uploads/read", async (route) => {
    await new Promise((resolve) => setTimeout(resolve, delayMs));
    await route.fulfill({ json: { files, problems: [] } });
  });
}

/** Signs a new account in and walks it to screen 3. */
async function toScreen3(page: Page, label: string): Promise<string> {
  const email = await signIn(page, testEmail(label), { stayOnWelcome: true });
  await passWelcome(page, "Not now", { stayOnRoster: true });
  await expect(page).toHaveURL(/\/welcome\/roster$/);
  await expect(page.getByRole("button", { name: "Choose files" })).toBeEnabled();
  return email;
}

async function drop(page: Page) {
  await page
    .locator('input[type="file"]')
    .setInputFiles({ name: "roster.pdf", mimeType: "application/pdf", buffer: readFileSync("test/fixtures/uploads/hs-football-roster.pdf") });
}

async function teamsOf(email: string) {
  const db = new pg.Client({ connectionString: process.env.DATABASE_URL });
  await db.connect();
  try {
    const { rows } = await db.query(
      `select r.school, r.mascot, r.primary_color as color, r.sport, r.season, (select count(*)::int from roster_players p where p.roster_id = r.id) as players, u.first_roster_at
         from users u left join rosters r on r.owner_id = u.id where u.email = $1`,
      [email],
    );
    return rows as {
      school: string | null;
      mascot: string | null;
      color: string | null;
      sport: string | null;
      season: string | null;
      players: number;
      first_roster_at: Date | null;
    }[];
  } finally {
    await db.end();
  }
}

test.describe("onboarding screen 3", () => {
  test.skip(!hasDatabase(), NO_DATABASE);

  test("a dropped roster becomes the first team and its board; Yes goes Home", async ({ page }) => {
    const email = await toScreen3(page, "roster");
    await expect(page.getByText("Your files are read to build your board, then deleted.")).toBeVisible();
    await fakeRead(page, [roster()], 800);
    await drop(page);
    // The calm reading state, with Jed's words while Claude reads.
    await expect(page.getByRole("status")).toContainText("Reading your roster");
    await expect(page.getByRole("status")).toContainText("This may take a few moments.");

    await expect(page.getByRole("heading", { level: 1, name: "Lakeview Lakers" })).toBeVisible();
    await expect(page.getByText("Football, 2026-27. 3 players.")).toBeVisible();
    const tiles = page.getByRole("list", { name: "Players" }).getByRole("listitem");
    await expect(tiles).toHaveCount(3);
    await expect(tiles.first()).toContainText("Passing: YDS 1,412, TD 14");
    await expect(tiles.nth(1)).toContainText("Shares #7 with Wesley Harrow");
    await expect(page.getByRole("list", { name: "Worth a look" })).toContainText("Two players wear #7.");

    expect(await teamsOf(email)).toMatchObject([{ school: "Lakeview", mascot: "Lakers", sport: "football", season: "2026-27", players: 3 }]);
    expect((await teamsOf(email))[0].first_roster_at).not.toBeNull();

    await page.getByRole("button", { name: "Yes", exact: true }).click();
    await expect(page).toHaveURL(/\/home$/);
    await page.goto("/welcome/roster");
    await expect(page).toHaveURL(/\/home$/);
  });

  test("asks only for what the roster didn't say, never keeps High School, and Something's off opens the team's page", async ({ page }) => {
    const email = await toScreen3(page, "roster-ask");
    await fakeRead(page, [roster({ school: null, mascot: null, color: null })]);
    await drop(page);
    await expect(page.getByText("The roster didn't say the team's name, its mascot or its color.")).toBeVisible();
    await expect(page.getByRole("group", { name: "Sport" })).toHaveCount(0);
    // Not now is there too (SPEC: every screen has one).
    await expect(page.getByRole("button", { name: "Not now", exact: true })).toBeVisible();
    const build = page.getByRole("button", { name: "Build my board" });
    await expect(build).toBeDisabled();
    await page.getByLabel("Team name", { exact: true }).fill("Harbor Point High School");
    await page.getByLabel("Mascot", { exact: true }).fill("Pirates");
    // The color can wait, but it's asked for, never guessed (Jed, Dec 29).
    await expect(build).toBeEnabled();
    await page.getByLabel("Team color", { exact: true }).fill("#0b6e4f");
    await expect(page.getByText("#0B6E4F")).toBeVisible();
    await build.click();

    await expect(page.getByRole("heading", { level: 1, name: "Harbor Point Pirates" })).toBeVisible();
    expect(await teamsOf(email)).toMatchObject([{ school: "Harbor Point", mascot: "Pirates", color: "#0b6e4f" }]);
    await page.getByRole("button", { name: "Something's off" }).click();
    await expect(page).toHaveURL(/\/teams\/[0-9a-f-]{36}$/);
    await expect(page.getByRole("heading", { level: 1, name: "Harbor Point Pirates 2026-27" })).toBeVisible();
  });

  test("a file it can't read says why, and the drop box comes back with nothing saved", async ({ page }) => {
    const email = await toScreen3(page, "roster-fail");
    await fakeRead(page, [{ index: 0, ok: false, source: null, code: "unsupported_type" }]);
    await drop(page);
    await expect(page.locator("main").getByRole("alert")).toHaveText("We can't read that kind of file. Try a PDF, a photo, a spreadsheet or a Word file.");
    await expect(page.getByText("Try another file")).toBeVisible();
    expect(await teamsOf(email)).toMatchObject([{ school: null, first_roster_at: null }]);
  });

  test("a season's stats with no roster make the team", async ({ page }) => {
    const email = await toScreen3(page, "roster-stats");
    const names = ["Okafor, Marcus", "Harrow, Owen", "Marchetti, Leo", "Thao, Vang", "Pruitt, Jaylen", "Total,"];
    const rows = names.map((name, i) => {
      const [last, first] = name.split(",").map((part) => part.trim());
      return { number: i < 5 ? `0${i + 1}` : null, first: first || null, last, date: null, opponent: null, values: [String(90 - i)] };
    });
    await fakeRead(page, [{ ...roster(), kinds: ["stats"], players: [], stats: [{ name: null, scope: "season", columns: ["PTS"], rows }] }]);
    await drop(page);
    // Nothing is saved until they say so (Jed, Dec 30).
    await expect(page.getByText("This looks like a stats sheet, not a roster")).toBeVisible();
    await expect(page.getByRole("list", { name: "Players in the stats" }).getByRole("listitem")).toHaveText([
      "#1 Marcus Okafor",
      "#2 Owen Harrow",
      "#3 Leo Marchetti",
      "#4 Vang Thao",
      "#5 Jaylen Pruitt",
    ]);
    expect(await teamsOf(email)).toMatchObject([{ school: null }]);
    await page.getByRole("button", { name: "Drop a different file" }).click();
    await drop(page);
    await page.getByRole("button", { name: "Use these players" }).click();
    await expect(page.getByRole("heading", { level: 1, name: "Lakeview Lakers" })).toBeVisible();
    await expect(page.getByText("The players came from the stats.")).toBeVisible();
    expect(await teamsOf(email)).toMatchObject([{ school: "Lakeview", players: 5 }]);
  });

  test("two teams in one file: asks which first, then adds the other without reading it again", async ({ page }) => {
    const email = await toScreen3(page, "roster-both");
    const both = roster();
    const away = { ...both.players[0], number: "3", first: "Renata", last: "Voss", team: 1 };
    await fakeRead(page, [{ ...both, otherTeams: [{ school: "Seaview", mascot: "Gulls", level: null, color: "#0b6e4f" }], players: [...both.players, away] }]);
    await drop(page);
    await expect(page.getByText("There are two teams in there")).toBeVisible();
    await page.getByRole("button", { name: "Seaview Gulls 1 player" }).click();
    await expect(page.getByRole("heading", { level: 1, name: "Seaview Gulls" })).toBeVisible();
    await expect(page.getByText("Lakeview Lakers is in there too.")).toBeVisible();
    await page.getByRole("button", { name: "Add that team too" }).click();
    await expect(page.getByRole("heading", { level: 1, name: "Lakeview Lakers" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Add that team too" })).toHaveCount(0);
    expect((await teamsOf(email)).map((team) => [team.school, team.players]).sort()).toEqual([
      ["Lakeview", 3],
      ["Seaview", 1],
    ]);
  });

  for (const [step, asks] of [
    ["which team first", "There are two teams in there"],
    ["stats, not a roster", "This looks like a stats sheet, not a roster"],
  ] as const)
    test(`"${step}" can wait too: Not now goes on with nothing saved`, async ({ page }) => {
      const email = await toScreen3(page, `roster-wait-${step.length}`);
      const both = roster();
      const names = ["Owen Harrow", "Marcus Okafor", "Renata Voss", "Isaac Long", "Dana Bell"].map((name) => name.split(" "));
      const rows = names.map(([first, last], i) => ({ number: String(i + 3), first, last, date: null, opponent: null, values: ["12"] }));
      await fakeRead(page, [
        step === "which team first"
          ? {
              ...both,
              otherTeams: [{ school: "Seaview", mascot: "Gulls", level: null, color: null }],
              players: [...both.players, { ...both.players[0], number: "3", first: "Renata", last: "Voss", team: 1 }],
            }
          : { ...both, kinds: ["stats"], players: [], stats: [{ name: "Rushing", scope: "season", columns: ["YDS"], rows }] },
      ]);
      await drop(page);
      await expect(page.getByText(asks)).toBeVisible();
      await page.getByRole("button", { name: "Not now" }).click();
      await expect(page).not.toHaveURL(/\/welcome\/roster/);
      expect((await teamsOf(email)).filter((team) => team.school)).toEqual([]);
    });

  test("a save that fails keeps what was read: Try again saves it", async ({ page }) => {
    const email = await toScreen3(page, "roster-again");
    let reads = 0;
    await page.route("**/api/uploads/read", (route) => {
      reads++;
      return route.fulfill({ json: { files: [roster()], problems: [] } });
    });
    await page.route("**/api/onboarding/first-team", (route) => route.abort("connectionreset"), { times: 1 });
    await drop(page);
    await page.getByRole("button", { name: "Try again" }).click();
    await expect(page.getByRole("heading", { level: 1, name: "Lakeview Lakers" })).toBeVisible();
    expect(reads).toBe(1);
    expect(await teamsOf(email)).toMatchObject([{ school: "Lakeview", players: 3 }]);
  });

  test("Cancel stops a read, a file let go outside the box counts, and a link says what to do", async ({ page }) => {
    const email = await toScreen3(page, "roster-cancel");
    await fakeRead(page, [roster()], 1500);
    await drop(page);
    await page.getByRole("button", { name: "Cancel" }).click();
    await expect(page.getByRole("button", { name: "Choose files" })).toBeEnabled();
    // The answer that was on its way isn't used.
    await page.waitForTimeout(2000);
    await expect(page.getByRole("button", { name: "Choose files" })).toBeEnabled();
    expect(await teamsOf(email)).toMatchObject([{ school: null }]);

    await page.evaluate(() => {
      const data = new DataTransfer();
      data.setData("text/plain", "https://www.example.com/roster");
      document.body.dispatchEvent(new ClipboardEvent("paste", { clipboardData: data, bubbles: true, cancelable: true }));
    });
    await expect(page.locator("main").getByRole("alert")).toContainText("That's a link");

    const kept = await page.evaluate(() => {
      const data = new DataTransfer();
      data.items.add(new File(["1 Ann Bell"], "roster.txt", { type: "text/plain" }));
      return ["dragover", "drop"].map((name) => {
        const event = new DragEvent(name, { dataTransfer: data, bubbles: true, cancelable: true });
        document.querySelector("h1")!.dispatchEvent(event);
        return event.defaultPrevented;
      });
    });
    expect(kept).toEqual([true, true]);
    await expect(page.getByRole("heading", { level: 1, name: "Lakeview Lakers" })).toBeVisible();
  });

  test("reads a real (made-up) roster PDF end to end", async ({ page }) => {
    test.skip(process.env.UPLOAD_E2E_LIVE !== "1", "Set UPLOAD_E2E_LIVE=1 to read for real (spends a few cents through OpenRouter).");
    test.setTimeout(120_000);
    const email = await toScreen3(page, "roster-live");
    await drop(page);
    // The PDF prints "Lakeview HS" and no mascot: the name comes without HS, and only the mascot is asked for.
    await expect(page.getByText("The roster didn't say its mascot or its color.")).toBeVisible({ timeout: 90_000 });
    await expect(page.locator("main").getByText("Lakeview", { exact: true })).toBeVisible();
    await page.getByLabel("Mascot", { exact: true }).fill("Lakers");
    await page.getByRole("button", { name: "Build my board" }).click();
    await expect(page.getByRole("heading", { level: 1, name: "Lakeview Lakers" })).toBeVisible();
    await expect(page.getByRole("list", { name: "Players" }).getByRole("listitem")).toHaveCount(12);
    await expect(page.getByRole("list", { name: "Worth a look" })).toContainText("Two players wear #7.");
    expect(await teamsOf(email)).toMatchObject([{ school: "Lakeview", mascot: "Lakers", sport: "football", players: 12 }]);
  });

  for (const [width, height] of [
    [1280, 800],
    [1440, 900],
  ] as const) {
    test(`no text under 18px and no side scroll at ${width}x${height}, before and after the board`, async ({ page }) => {
      await page.setViewportSize({ width, height });
      await toScreen3(page, `roster-size-${width}`);
      expect(await smallText(page)).toEqual([]);
      expect(await sideScroll(page)).toBeLessThanOrEqual(0);
      await fakeRead(page, [roster()]);
      await drop(page);
      await expect(page.getByRole("heading", { level: 1, name: "Lakeview Lakers" })).toBeVisible();
      expect(await smallText(page)).toEqual([]);
      expect(await sideScroll(page)).toBeLessThanOrEqual(0);
    });
  }
});
