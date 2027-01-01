import { expect, test, type Page } from "@playwright/test";
import pg from "pg";
import data from "../lib/practice/basketball.json";
import { seedPractice } from "../scripts/seedPractice.mjs";
import { NO_DATABASE, hasDatabase, sideScroll, signIn, smallText, testEmail } from "./helpers";

// Storylines (Phase 5, Jed, Dec 4), on the made-up practice teams: Create
// Game lists what the two teams' uploads give, the announcer pins, hides,
// edits, moves and adds their own, and Start game carries it all (and the
// "Same or similar names" pick) to the live screen, whose storyline boards show
// exactly the pinned headlines, lit while their player's tile is open. Every
// school and player is made up.

const ZONE = "America/Chicago";
test.use({ timezoneId: ZONE, viewport: { width: 1280, height: 800 } });

async function seed(email: string): Promise<{ owner: string; teams: Record<string, string> }> {
  const db = new pg.Client({ connectionString: process.env.DATABASE_URL });
  await db.connect();
  try {
    const {
      rows: [{ id }],
    } = await db.query("select id from users where email = $1", [email]);
    const { teams } = await seedPractice(db, id, data, { timeZone: ZONE });
    return { owner: id, teams };
  } finally {
    await db.end();
  }
}

/** One storyline's row on Create Game. */
const row = (page: Page, headline: string) => page.getByRole("region", { name: "Storylines" }).getByRole("listitem").filter({ hasText: headline });

/** Every storyline on the live screen, the away team's board first, as shown (the headline, then its support). */
async function shown(page: Page): Promise<string[]> {
  return page
    .getByRole("complementary", { name: /storylines$/ })
    .locator("[data-story] b")
    .evaluateAll((items) => items.map((item) => item.textContent ?? ""));
}

test.describe("Storylines", () => {
  test.skip(!hasDatabase(), NO_DATABASE);

  test("set up on Create Game, shown pinned on the live screen, lit by a tile", async ({ page }) => {
    test.setTimeout(120_000);
    const email = await signIn(page, testEmail("storylines"));
    const { owner, teams } = await seed(email);

    await page.goto(`/games/new?home=${teams.falcons}&away=${teams.comets}`);
    const section = page.getByRole("region", { name: "Storylines" });
    // One line until it's opened (Jed, Dec 30).
    await expect(section.getByRole("heading", { name: "13 storylines on the board" })).toBeVisible({ timeout: 15_000 });
    await expect(section.getByText("Pruitt is 12 points from 1,000")).toHaveCount(0);
    await section.getByRole("button", { name: "Review" }).click();
    // Each team has its own list, its top 12 pinned from the start (Jed, Dec 27).
    const [comets, falcons] = ["Comets", "Falcons"].map((name) => section.getByRole("region", { name: `${name} storylines` }));
    await expect(comets.getByText("7 of 12 pinned")).toBeVisible({ timeout: 15_000 });
    await expect(falcons.getByText("6 of 12 pinned")).toBeVisible();
    await expect(row(page, "Pruitt is 12 points from 1,000")).toContainText("Milestone");
    await expect(row(page, "Pruitt is 12 points from 1,000")).toContainText("From Falcons career stats, uploaded");
    expect(await sideScroll(page)).toBeLessThanOrEqual(0);
    expect(await smallText(page)).toEqual([]);

    // Hide one, edit one, move one up, and add one of the announcer's own.
    await page.getByRole("button", { name: "Hide “Won 9 straight at home”" }).click();
    await expect(falcons.getByText("5 of 12 pinned")).toBeVisible();
    await expect(row(page, "Won 9 straight at home").getByRole("button", { name: "Show again" })).toBeVisible();

    await page.getByRole("button", { name: "Edit “Pruitt is 12 points from 1,000”" }).click();
    const headline = section.getByRole("textbox", { name: "Headline" });
    await headline.fill("Pruitt needs twelve more for one thousand points tonight");
    await section.getByRole("button", { name: "Save" }).click();
    await expect(section.getByText("8 words at most. This has 9.")).toBeVisible();
    await headline.fill("Pruitt needs 12 for 1,000");
    await section.getByRole("button", { name: "Save" }).click();
    await expect(row(page, "Pruitt needs 12 for 1,000")).toBeVisible();

    await page.getByRole("button", { name: "Move “Nguyen leads the Comets at 5.5 assists” up" }).click();

    await section.getByRole("button", { name: "Add your own" }).click();
    await section.getByRole("combobox", { name: "About" }).selectOption({ label: "Comets" });
    await section.getByRole("textbox", { name: "Headline" }).fill("Comets coach in his 20th season");
    await section.getByRole("button", { name: "Add storyline" }).click();
    await expect(comets.getByText("8 of 12 pinned")).toBeVisible();

    // Start game: straight to the live screen, with no board of their own to pick.
    await page.getByRole("button", { name: "Start game now" }).click();
    await expect(page).toHaveURL(/\/games\/[0-9a-f-]+\/live$/, { timeout: 15_000 });
    const gameId = page.url().match(/games\/([0-9a-f-]+)\/live/)![1];

    // The live screen shows nothing until its game has loaded, and the first visit to it builds the page too.
    await expect(page.locator("[data-story]").first()).toBeVisible({ timeout: 30_000 });
    // Exactly the pinned headlines, each team's on its own board, in the announcer's order.
    await expect
      .poll(() => shown(page))
      .toEqual([
        "Hargrove hit the game-winner vs. Tolland Ridge.",
        "Hargrove leads the Comets at 22.0 points.",
        "Nguyen leads the Comets at 5.5 assists.",
        "Tuipulotu leads the Comets at 9.5 rebounds.",
        "Tuipulotu's season high: 24 points vs. Seaview.",
        "Tuipulotu's season high: 14 rebounds vs. Seaview.",
        "Comets' season high: 82 at Seaview.",
        "Comets coach in his 20th season.",
        "Pruitt needs 12 for 1,000.",
        "Pruitt leads the Falcons at 19.0 points.",
        "Blankenship leads the Falcons at 2.3 blocks.",
        "First of two with the Comets.",
        "Falcons' season high: 83 vs. Stonegate.",
      ]);
    expect(await smallText(page)).toEqual([]);
    expect(await sideScroll(page)).toBeLessThanOrEqual(0);

    // A tap opens Hargrove's tile: his two storylines light, and go dark when it closes.
    const lit = () => page.locator("[data-story][data-lit] b").evaluateAll((items) => items.map((item) => item.textContent ?? ""));
    expect(await lit()).toEqual([]);
    await page.getByRole("button", { name: "Open Tyson Hargrove" }).click();
    await expect.poll(lit).toEqual(["Hargrove hit the game-winner vs. Tolland Ridge.", "Hargrove leads the Comets at 22.0 points."]);
    await page.keyboard.press("Escape");
    await expect.poll(lit).toEqual([]);

    // The game kept the choices (createGame.spec checks the pick Start used to drop).
    const db = new pg.Client({ connectionString: process.env.DATABASE_URL });
    await db.connect();
    try {
      const {
        rows: [game],
      } = await db.query("select storyline_setup from called_games where owner_id = $1 and id = $2", [owner, gameId]);
      expect(game.storyline_setup.pinned).toHaveLength(13);
      expect(game.storyline_setup.added[0]).toMatchObject({ headline: "Comets coach in his 20th season", kind: "yours" });
    } finally {
      await db.end();
    }

    // Back on the live screen after a reload: the same storylines (worked out again, choices kept).
    await page.reload();
    await expect.poll(() => shown(page)).toContain("Comets coach in his 20th season.");
  });

  test("a storyline typed but not added is kept by Done, by editing another, and by Schedule; one that's too long says so", async ({ page }) => {
    test.setTimeout(90_000);
    const email = await signIn(page, testEmail("storylines-typed"));
    const { teams } = await seed(email);
    await page.goto(`/games/new?home=${teams.falcons}&away=${teams.comets}`);
    const section = page.getByRole("region", { name: "Storylines" });
    const headline = section.getByRole("textbox", { name: "Headline" });
    await section.getByRole("button", { name: "Review" }).click();

    await section.getByRole("button", { name: "Add your own" }).click();
    await headline.fill("Gym renamed this week");
    await section.getByRole("button", { name: "Done" }).click();
    await expect(section.getByRole("heading", { name: "14 storylines on the board" })).toBeVisible();
    await section.getByRole("button", { name: "Review" }).click();

    await page.getByRole("button", { name: "Edit “Won 9 straight at home”" }).click();
    await headline.fill("Nine in a row at home");
    await page.getByRole("button", { name: "Edit “Gym renamed this week”" }).click();
    await expect(row(page, "Nine in a row at home")).toBeVisible();
    await section.getByRole("button", { name: "Cancel" }).click();

    // Leaving asks first, now that there's something to lose.
    const asked: string[] = [];
    page.on("dialog", (dialog) => {
      asked.push(dialog.message());
      void dialog.dismiss();
    });
    await page.getByRole("link", { name: "Teams", exact: true }).click();
    await expect.poll(() => asked).toEqual(["This game isn't saved, and neither are your storylines. Leave anyway?"]);

    await section.getByRole("button", { name: "Add your own" }).click();
    await headline.fill("Both of these teams have not lost since the middle of November");
    const soon = new Date(Date.now() + 3 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
    await page.getByLabel("Date").fill(soon);
    await page.getByLabel("Start time").fill("19:00");
    await page.getByRole("button", { name: "Schedule game" }).click();
    await expect(page.getByText("One of your storylines isn't finished. Fix it or cancel it first.")).toBeVisible();
    await headline.fill("Neither has lost since November");
    await page.getByRole("button", { name: "Schedule game" }).click();
    await expect(page).toHaveURL(/\/games\?scheduled=/, { timeout: 15_000 });

    await page
      .getByRole("link", { name: /^Edit / })
      .last()
      .click();
    await section.getByRole("button", { name: "Review" }).click();
    for (const kept of ["Gym renamed this week", "Nine in a row at home", "Neither has lost since November"]) await expect(row(page, kept)).toBeVisible();
  });

  test("a storyline half typed when a team's line is cleared is still there when the team is picked again (code review, Dec 30)", async ({ page }) => {
    test.setTimeout(60_000);
    const email = await signIn(page, testEmail("storylines-repick"));
    const { teams } = await seed(email);
    await page.goto(`/games/new?home=${teams.falcons}&away=${teams.comets}`);
    const section = page.getByRole("region", { name: "Storylines" });
    await section.getByRole("button", { name: "Review" }).click();
    await section.getByRole("button", { name: "Add your own" }).click();
    const long = "Both of these teams have not lost since the middle of November";
    await section.getByRole("textbox", { name: "Headline" }).fill(long);
    const away = page.getByRole("combobox", { name: "Away" });
    const name = await away.inputValue();
    await away.fill(name.slice(0, 5));
    await expect(section).toBeHidden();
    await page.getByRole("option", { name }).click();
    await expect(section.getByRole("textbox", { name: "Headline" })).toHaveValue(long);
    await page.getByRole("button", { name: "Start game now" }).click();
    await expect(page.getByText("One of your storylines isn't finished. Fix it or cancel it first.")).toBeVisible();
    await section.getByRole("button", { name: "Cancel" }).click();
    await page.getByRole("button", { name: "Start game now" }).click();
    await expect(page).toHaveURL(/\/live/, { timeout: 15_000 });
  });
});
