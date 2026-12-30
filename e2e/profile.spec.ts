import { expect, test } from "@playwright/test";
import pg from "pg";
import { NO_DATABASE, hasDatabase, sideScroll, signIn, smallText, testEmail } from "./helpers";

// The profile window (SPEC, Top-Right Corner Profile; Jed, Dec 2) against the
// test database: it opens from the header, edits save themselves, Night booth
// changes the page at once and is remembered (this browser and the account),
// the email switches save, and Games greys its switches when reminder emails
// are off. Every name is made up.

async function withDb<T>(fn: (db: pg.Client) => Promise<T>): Promise<T> {
  const db = new pg.Client({ connectionString: process.env.DATABASE_URL });
  await db.connect();
  try {
    return await fn(db);
  } finally {
    await db.end();
  }
}

const settings = (email: string) =>
  withDb(
    async (db) =>
      (await db.query("select name, sports, display_mode, reminder_emails, recap_emails, tips_emails from users where email = $1", [email])).rows[0] as {
        name: string | null;
        sports: string[];
        display_mode: string;
        reminder_emails: boolean;
        recap_emails: boolean;
        tips_emails: boolean;
      },
  );

const mode = (page: import("@playwright/test").Page) => page.evaluate(() => document.documentElement.dataset.mode ?? "light");

test.describe("the profile window", () => {
  test.skip(!hasDatabase(), NO_DATABASE);

  test("opens from the header on Profile; the name and a sport save themselves; Esc closes", async ({ page }) => {
    const email = await signIn(page, testEmail("profile"));
    await page.goto("/home");
    await page.getByRole("banner").getByRole("button", { name: "Your account" }).click();
    const dialog = page.getByRole("dialog", { name: "Your profile" });
    await expect(dialog.getByRole("button", { name: "Profile" })).toHaveAttribute("aria-current", "page");
    await expect(dialog.getByText(email, { exact: true })).toBeVisible();

    await dialog.getByLabel("Name").fill("Casey Moreno");
    await dialog.getByLabel("Name").press("Enter");
    await expect(dialog.getByText("Saved.")).toBeVisible();
    // One save at a time (PGlite, DEV_NOTES).
    await expect.poll(async () => (await settings(email)).name).toBe("Casey Moreno");
    // The page refreshes for the new initials (the header is behind the window, so found by its label, not its role).
    await expect(page.locator('header [aria-label="Your account"]')).toHaveText("CM");
    // An empty name goes back to the last one, and doesn't look saved.
    await dialog.getByLabel("Name").fill("");
    await dialog.getByLabel("Name").press("Enter");
    await expect(dialog.getByLabel("Name")).toHaveValue("Casey Moreno");
    await expect(dialog.getByText("Saved.")).toHaveCount(0);
    await dialog.getByRole("button", { name: "Volleyball" }).click();
    await expect.poll(async () => (await settings(email)).sports).toContain("volleyball");
    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();
    // The new name's initials on the profile button.
    await expect(page.getByRole("banner").getByRole("button", { name: "Your account" })).toHaveText("CM");
  });

  test("Night booth changes the page at once, and is remembered here and on another laptop", async ({ page, browser }) => {
    const email = await signIn(page, testEmail("profile-night"));
    await page.goto("/teams");
    await page.getByRole("button", { name: "Your account" }).click();
    const dialog = page.getByRole("dialog", { name: "Your profile" });
    await dialog.getByRole("button", { name: "Personalization" }).click();
    await dialog.getByRole("button", { name: "Night booth" }).click();
    expect(await mode(page)).toBe("night");
    await expect.poll(async () => (await settings(email)).display_mode).toBe("night");

    // Reload: on before React runs, so no light flash.
    await page.reload();
    expect(await mode(page)).toBe("night");

    // Another laptop with nothing remembered picks it up from the account.
    const other = await browser.newContext();
    const laptop = await other.newPage();
    await signIn(laptop, email);
    await laptop.goto("/home");
    await expect.poll(() => mode(laptop)).toBe("night");
    await other.close();

    // And back to Light.
    await page.getByRole("button", { name: "Your account" }).click();
    await page.getByRole("dialog").getByRole("button", { name: "Personalization" }).click();
    await page.getByRole("dialog").getByRole("button", { name: "Light", exact: true }).click();
    expect(await mode(page)).toBe("light");
  });

  test("the email switches save, and Games greys its switches when reminders are off", async ({ page }) => {
    const email = await signIn(page, testEmail("profile-emails"));
    await page.goto("/games");
    await page.getByRole("button", { name: "Your account" }).click();
    const dialog = page.getByRole("dialog", { name: "Your profile" });
    await dialog.getByRole("button", { name: "Notifications" }).click();
    await dialog.getByRole("switch", { name: "Game-day reminder emails" }).click();
    // One save at a time: PGlite can hang on two writes to one row at once (DEV_NOTES); real Postgres waits.
    await expect.poll(async () => (await settings(email)).reminder_emails).toBe(false);
    await dialog.getByRole("switch", { name: "Recap emails" }).click();
    await expect.poll(async () => (await settings(email)).recap_emails).toBe(false);
    await dialog.getByRole("switch", { name: "Tips and season news" }).click();
    await expect.poll(async () => (await settings(email)).tips_emails).toBe(false);

    await dialog.getByRole("button", { name: "Subscription" }).click();
    await expect(dialog.getByText("Free while we launch.")).toBeVisible();
    await page.keyboard.press("Escape");

    // A scheduled game, so Games has a switch to grey.
    await withDb(async (db) => {
      const {
        rows: [{ id: owner }],
      } = await db.query("select id from users where email = $1", [email]);
      const {
        rows: [{ id: team }],
      } = await db.query(
        "insert into rosters (owner_id, school, mascot, sport, season, roster_key) values ($1, 'Harbor Point', 'Mariners', 'basketball', '2026-27', 'harbor point|basketball') returning id",
        [owner],
      );
      await db.query(
        `insert into called_games (owner_id, status, started_at, game_date, home_roster_id, sport, starts_at, time_zone)
         values ($1, 'draft', null, current_date + 2, $2, 'basketball', now() + interval '2 days', 'America/Chicago')`,
        [owner, team],
      );
    });
    await page.reload();
    await expect(page.getByText("Reminder emails are off in your profile.")).toBeVisible();
    await expect(page.getByRole("switch", { name: /Reminder emails for/ })).toBeDisabled();
  });

  for (const [width, height] of [
    [1280, 800],
    [1440, 900],
  ] as const) {
    test(`no text under 18px and no side scroll at ${width}x${height}`, async ({ page }) => {
      await page.setViewportSize({ width, height });
      await signIn(page, testEmail(`profile-size-${width}`));
      await page.goto("/home");
      await page.getByRole("button", { name: "Your account" }).click();
      const dialog = page.getByRole("dialog", { name: "Your profile" });
      for (const section of ["Profile", "Analytics", "Personalization", "Notifications", "Subscription"]) {
        await dialog.getByRole("button", { name: section, exact: true }).click();
        await expect(dialog.getByRole("heading", { level: 2 }).first()).toBeVisible();
        expect(await smallText(page), section).toEqual([]);
        expect(await sideScroll(page), section).toBeLessThanOrEqual(0);
      }
    });
  }
});
