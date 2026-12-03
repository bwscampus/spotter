import { expect, test } from "@playwright/test";
import pg from "pg";
import data from "../lib/practice/basketball.json";
import { seedPractice } from "../scripts/seedPractice.mjs";
import { NO_DATABASE, hasDatabase, signIn, testEmail } from "./helpers";

// The practice teams (lib/practice/basketball.json) as an account sees them
// after `npm run db:seed-practice`: both teams on Teams, the Falcons' 0 and 00
// with their stat lines on the team page, their Dec 11 game on Games and Home,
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
    return await seedPractice(db, id, data, { timeZone: ZONE });
  } finally {
    await db.end();
  }
}

test.describe("Practice teams", () => {
  test.skip(!hasDatabase(), NO_DATABASE);

  test("show up on Teams, the team page, Games, Home and Create Game", async ({ page }) => {
    const email = await signIn(page, testEmail("practice"));
    const { teams } = await seed(email);

    await page.goto("/teams");
    await expect(page.getByText("Ashford Glen", { exact: false }).first()).toBeVisible();
    await expect(page.getByText("Kettle Creek", { exact: false }).first()).toBeVisible();

    await page.goto(`/teams/${teams.falcons}`);
    await expect(page.getByText("Pruitt").first()).toBeVisible();
    await expect(page.getByText("Nwachukwu").first()).toBeVisible();
    await expect(page.getByText("00", { exact: true }).first()).toBeVisible();
    await expect(page.getByText("0", { exact: true }).first()).toBeVisible();
    await expect(page.getByText(/PPG 19\.0/).first()).toBeVisible();

    await page.goto("/games");
    await expect(page.getByText(/Kettle Creek Comets/).first()).toBeVisible();
    await expect(page.getByText(/Dec 11/).first()).toBeVisible();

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
