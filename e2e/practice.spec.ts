import { expect, test } from "@playwright/test";
import pg from "pg";
import data from "../lib/practice/basketball.json";
import { seedPractice } from "../scripts/seedPractice.mjs";
import { NO_DATABASE, hasDatabase, signIn, testEmail, upcoming } from "./helpers";

// The practice teams (lib/practice/basketball.json) as an account sees them
// after `npm run db:seed-practice`: both teams on Teams, the Falcons' 0 and 00
// with their stat lines on the team page, their game (moved a week ahead here) on Games and Home,
// and the two Carters in Create Game's "Same or similar names". Every school
// and player is made up.

const ZONE = "America/Chicago";
test.use({ timezoneId: ZONE });

async function seed(email: string): Promise<{ teams: Record<string, string>; gameId: string }> {
  const db = new pg.Client({ connectionString: process.env.DATABASE_URL });
  await db.connect();
  try {
    const {
      rows: [{ id }],
    } = await db.query("select id from users where email = $1", [email]);
    return await seedPractice(db, id, upcoming(data), { timeZone: ZONE });
  } finally {
    await db.end();
  }
}

test.describe("Practice teams", () => {
  test.skip(!hasDatabase(), NO_DATABASE);

  test("show up on Teams, the team page, Games, Home and Create Game", async ({ page }) => {
    test.setTimeout(90_000);
    const email = await signIn(page, testEmail("practice"));
    const { teams } = await seed(email);

    await page.goto("/teams");
    await expect(page.getByText("Ashford Glen", { exact: false }).first()).toBeVisible();
    await expect(page.getByText("Kettle Creek", { exact: false }).first()).toBeVisible();

    await page.goto(`/teams/${teams.falcons}`);
    // "0" and "00" are different jerseys: each on its own player's row.
    const pruitt = page.getByRole("row").filter({ hasText: "Jaylen Pruitt" });
    const nwachukwu = page.getByRole("row").filter({ hasText: "Obinna Nwachukwu" });
    await expect(pruitt.getByRole("cell").first()).toHaveText("0");
    await expect(nwachukwu.getByRole("cell").first()).toHaveText("00");
    await expect(pruitt).toContainText("PPG 19.0");

    await page.goto("/games");
    await expect(page.getByText(/Kettle Creek Comets/).first()).toBeVisible();
    const day = new Intl.DateTimeFormat("en-US", { timeZone: "UTC", month: "short", day: "numeric" }).format(
      new Date(`${upcoming(data).matchup.game_date}T12:00:00Z`),
    );
    await expect(page.getByText(new RegExp(day)).first()).toBeVisible();

    await page.goto("/home");
    await expect(page.getByText(/Kettle Creek/).first()).toBeVisible();

    await page.goto("/games/new");
    const line = (label: string) => page.getByRole("combobox", { name: label, exact: true });
    await line("Home").click();
    await line("Home").fill("ashford");
    await page.getByRole("option", { name: /Ashford Glen Falcons/ }).click();
    await line("Away").click();
    await line("Away").fill("kettle");
    await page.getByRole("option", { name: /Kettle Creek Comets/ }).click();
    // Both Carters start and score, so both open on "Carter" and there is no pick (lib/sameNames.ts, allOpen).
    // The two teams' players load after the picks; the local test database can take a while.
    const names = page.getByRole("region", { name: "Same or similar names" });
    await expect(names).toContainText("Darius Carter", { timeout: 30_000 });
    await expect(names).toContainText("Isaiah Carter");
    await expect(names.getByRole("radiogroup")).toHaveCount(0);
  });
});
