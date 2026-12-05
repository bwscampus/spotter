import { expect, test, type Page } from "@playwright/test";
import pg from "pg";
import data from "../lib/practice/basketball.json";
import { seedPractice } from "../scripts/seedPractice.mjs";
import { NO_DATABASE, hasDatabase, sideScroll, signIn, smallText, testEmail } from "./helpers";

// Storylines (Phase 5, Jed, Dec 4), on the made-up practice teams: Create
// Game lists what the two teams' uploads give, the announcer pins, hides,
// edits, moves and adds their own, and Start game carries it all (and the
// "Same or similar names" pick) to the live screen, whose left column shows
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

/** A team's storylines on the live screen, as shown (one that didn't fit isn't). */
async function shown(page: Page, team: string): Promise<string[]> {
  return page
    .getByRole("region", { name: `${team}: storylines and schedule` })
    .locator("[data-story]:not([data-cut])")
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
    await expect(section.getByText("5 of 8 pinned")).toBeVisible({ timeout: 15_000 });
    await expect(row(page, "Pruitt is 12 points from 1,000")).toContainText("Milestone");
    await expect(row(page, "Pruitt is 12 points from 1,000")).toContainText("From Falcons career stats, uploaded");
    expect(await sideScroll(page)).toBeLessThanOrEqual(0);
    expect(await smallText(page)).toEqual([]);

    // Pin one, hide one, edit one, move one up, and add one of the announcer's own.
    await row(page, "Hargrove leads the Comets at 22.0 points").getByRole("button", { name: "Pin" }).click();
    await expect(section.getByText("6 of 8 pinned")).toBeVisible();
    await page.getByRole("button", { name: "Hide “Won 9 straight at home”" }).click();
    await expect(section.getByText("5 of 8 pinned")).toBeVisible();
    await expect(row(page, "Won 9 straight at home").getByRole("button", { name: "Show again" })).toBeVisible();

    await page.getByRole("button", { name: "Edit “Pruitt is 12 points from 1,000”" }).click();
    const headline = section.getByRole("textbox", { name: "Headline" });
    await headline.fill("Pruitt needs twelve more for one thousand points tonight");
    await section.getByRole("button", { name: "Save" }).click();
    await expect(section.getByText("8 words at most. This has 9.")).toBeVisible();
    await headline.fill("Pruitt needs 12 for 1,000");
    await section.getByRole("button", { name: "Save" }).click();
    await expect(row(page, "Pruitt needs 12 for 1,000")).toBeVisible();

    await page.getByRole("button", { name: "Move “Hargrove leads the Comets at 22.0 points” up" }).click();

    await section.getByRole("button", { name: "Add your own" }).click();
    await section.getByRole("combobox", { name: "About" }).selectOption({ label: "Comets" });
    await section.getByRole("textbox", { name: "Headline" }).fill("Comets coach in his 20th season");
    await section.getByRole("button", { name: "Add storyline" }).click();
    await expect(section.getByText("6 of 8 pinned")).toBeVisible();

    // Start game: the board picker (the account's first basketball game), then the live screen.
    await page.getByRole("button", { name: "Start game" }).click();
    await page.getByRole("button", { name: /Number rows/ }).click();
    await expect(page).toHaveURL(/\/games\/[0-9a-f-]+\/live$/);
    const gameId = page.url().match(/games\/([0-9a-f-]+)\/live/)![1];

    // Exactly the pinned headlines, in the announcer's order, under their teams.
    await expect.poll(() => shown(page, "Falcons")).toEqual(["Pruitt needs 12 for 1,000", "Pruitt leads the Falcons at 19.0 points", "Blankenship leads the Falcons at 2.3 blocks"]);
    await expect.poll(() => shown(page, "Comets")).toEqual([
      "Hargrove hit the game-winner vs. Tolland Ridge",
      "Hargrove leads the Comets at 22.0 points",
      "Comets coach in his 20th season",
    ]);
    expect(await smallText(page)).toEqual([]);
    expect(await sideScroll(page)).toBeLessThanOrEqual(0);

    // A tap opens Hargrove's tile: his two storylines light, and go dark when it closes.
    const lit = () => page.locator("[data-story][data-lit]").evaluateAll((items) => items.map((item) => item.textContent ?? ""));
    expect(await lit()).toEqual([]);
    await page.getByRole("button", { name: "Open Tyson Hargrove" }).click();
    await expect.poll(lit).toEqual(["Hargrove hit the game-winner vs. Tolland Ridge", "Hargrove leads the Comets at 22.0 points"]);
    await page.keyboard.press("Escape");
    await expect.poll(lit).toEqual([]);

    // The game kept the choices (createGame.spec checks the pick Start used to drop).
    const db = new pg.Client({ connectionString: process.env.DATABASE_URL });
    await db.connect();
    try {
      const {
        rows: [game],
      } = await db.query(
        "select storyline_setup from called_games where owner_id = $1 and id = $2",
        [owner, gameId],
      );
      expect(game.storyline_setup.pinned).toHaveLength(6);
      expect(game.storyline_setup.added[0]).toMatchObject({ headline: "Comets coach in his 20th season", kind: "yours" });
    } finally {
      await db.end();
    }

    // Back on the live screen after a reload: the same storylines (worked out again, choices kept).
    await page.reload();
    await expect.poll(() => shown(page, "Comets")).toContain("Comets coach in his 20th season");
  });

  test("a storyline that grows (a lit one is semibold) makes its list fit again", async ({ page }) => {
    test.setTimeout(120_000);
    const email = await signIn(page, testEmail("storylines-fit"));
    const { teams } = await seed(email);
    await page.goto(`/games/new?home=${teams.falcons}&away=${teams.comets}`);
    await expect(page.getByText("5 of 8 pinned")).toBeVisible({ timeout: 15_000 });
    await page.getByRole("button", { name: "Start game" }).click();
    await page.getByRole("button", { name: /Number rows/ }).click();
    const list = page.getByRole("region", { name: "Falcons: storylines and schedule" }).locator("[data-stories]");
    await expect(list.locator("[data-story]").first()).toBeVisible();
    // Each storyline is marked cut exactly when it's pushed out of view.
    const marks = () =>
      list.locator("[data-story]").evaluateAll((items) => {
        const left = items[0].parentElement!.getBoundingClientRect().left;
        return items.map((item) => item.hasAttribute("data-cut") === item.getBoundingClientRect().left - left >= 1);
      });
    expect(await marks()).toEqual([true, true, true, true]);
    await list
      .locator("[data-story]")
      .first()
      .evaluate((item) => {
        item.textContent += " and a much longer line that wraps onto several more rows in this column";
      });
    await expect.poll(marks).toEqual([true, true, true, true]);
    await expect(list.locator("[data-story][data-cut]")).not.toHaveCount(0);
  });
});
