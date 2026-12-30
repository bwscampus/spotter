import { expect, test } from "@playwright/test";
import pg from "pg";
import data from "../lib/practice/basketball.json";
import { seedPractice } from "../scripts/seedPractice.mjs";
import { NO_DATABASE, hasDatabase, signIn, testEmail, upcomingPractice } from "./helpers";

// A save that can't go through says why, in words that help, and never leaves
// a button spinning: with no wifi, and signed out in another tab, on the
// screens whose saves only answer yes or no.

const ZONE = "America/Chicago";
test.use({ timezoneId: ZONE, viewport: { width: 1280, height: 800 } });

const SIGNED_OUT = /You've been signed out\. Sign in again in a new tab, then come back here and try again\./;
const NO_WIFI = /You're not connected to the internet\. Check your wifi, then try again\./;

async function seed(email: string) {
  const db = new pg.Client({ connectionString: process.env.DATABASE_URL });
  await db.connect();
  try {
    const { rows } = await db.query("select id from users where email = $1", [email]);
    return await seedPractice(db, rows[0].id, upcomingPractice(data, ZONE).data, { timeZone: ZONE });
  } finally {
    await db.end();
  }
}

test.describe("a save that can't go through", () => {
  test.skip(!hasDatabase(), NO_DATABASE);

  test("says there's no wifi, or that you've been signed out", async ({ page, context }) => {
    test.setTimeout(150_000);
    const { teams, gameId } = await seed(await signIn(page, testEmail("not-saved")));

    // Each opens a screen, ready to save, and gives back the save.
    const screens: Record<string, () => Promise<() => Promise<void>>> = {
      "email the invite": async () => {
        await page.goto(`/games/${gameId}/invite`);
        await page.getByRole("button", { name: "Email it" }).click();
        await page.getByLabel("Your partner's email").fill("pat@example.com");
        return () => page.getByRole("button", { name: "Send the email" }).click();
      },
      "make a new link": async () => {
        await page.goto(`/games/${gameId}/invite`);
        await page.getByRole("button", { name: "Make a new link" }).click();
        return () =>
          page
            .getByRole("button", { name: /new link/i })
            .last()
            .click();
      },
      "start a game": async () => {
        await page.goto(`/games/new?home=${teams.falcons}&away=${teams.comets}`);
        const button = page.getByRole("button", { name: "Start game" });
        await expect(button).toBeEnabled();
        return () => button.click();
      },
      "a game's reminders": async () => {
        await page.goto("/games");
        return () => page.getByRole("switch").first().click();
      },
      "your name": async () => {
        await page.goto("/home");
        await page.getByRole("banner").getByRole("button", { name: "Your account" }).click();
        const name = page.getByRole("dialog").getByLabel("Name", { exact: true });
        await expect(name).toBeVisible();
        return async () => {
          await name.fill("Dana Reyes");
          await name.press("Tab");
        };
      },
    };

    for (const [what, open] of Object.entries(screens)) {
      const save = await open();
      await context.setOffline(true);
      await save();
      await expect(page.getByText(NO_WIFI).first(), `${what}, no wifi`).toBeVisible({ timeout: 15_000 });
      await expect(page.locator("button[aria-busy=true]"), `${what}, no wifi`).toHaveCount(0);
      await context.setOffline(false);
    }

    for (const [what, open] of Object.entries(screens)) {
      const save = await open();
      const cookies = await context.cookies();
      await context.clearCookies();
      await save();
      await expect(page.getByText(SIGNED_OUT).first(), `${what}, signed out`).toBeVisible({ timeout: 15_000 });
      await expect(page.locator("button[aria-busy=true]"), `${what}, signed out`).toHaveCount(0);
      // Signed in again, as from another tab.
      await context.addCookies(cookies);
    }
  });
});
