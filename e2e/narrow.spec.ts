import { expect, test } from "@playwright/test";
import pg from "pg";
import data from "../lib/practice/basketball.json";
import { seedPractice } from "../scripts/seedPractice.mjs";
import { NO_DATABASE, hasDatabase, sideScroll, signIn, testEmail, textOnText, upcomingPractice } from "./helpers";

// The Teams and Games lists where there's less room than a laptop's full
// window: a phone, a laptop zoomed to 200% or 150%, and Chrome on half the
// screen. Nothing on top of anything else, nothing off the side.

const ZONE = "America/Chicago";

async function seed(email: string): Promise<void> {
  const db = new pg.Client({ connectionString: process.env.DATABASE_URL });
  await db.connect();
  try {
    const { rows } = await db.query("select id from users where email = $1", [email]);
    const { data: practice } = upcomingPractice(data, ZONE);
    const { teams } = await seedPractice(db, rows[0].id, practice, { timeZone: ZONE });
    await db.query(
      `insert into called_games (owner_id, home_roster_id, away_roster_id, home_school, away_school, sport, status, started_at, ended_at, home_score, away_score)
       values ($1, $2, $3, 'Ashford Glen Falcons', 'Kettle Creek Comets', 'basketball', 'ended', now() - interval '3 days', now() - interval '3 days', 61, 58)`,
      [rows[0].id, teams.falcons, teams.comets],
    );
  } finally {
    await db.end();
  }
}

for (const [name, viewport, phone] of [
  ["a phone", { width: 390, height: 844 }, true],
  ["a laptop at 200%", { width: 640, height: 400 }, false],
  ["half a laptop's screen", { width: 720, height: 900 }, false],
  ["a laptop at 150%", { width: 853, height: 533 }, false],
  ["a small tablet", { width: 1000, height: 700 }, false],
] as const) {
  test(`Teams and Games fit ${name}`, async ({ browser }) => {
    test.skip(!hasDatabase(), NO_DATABASE);
    const page = await (await browser.newContext({ viewport, isMobile: phone, hasTouch: phone, timezoneId: ZONE })).newPage();
    await seed(await signIn(page, testEmail("narrow")));
    for (const path of ["/teams", "/games"]) {
      await page.goto(path);
      const rows = page.locator("main tbody tr");
      await expect(rows).toHaveCount(2);
      expect(await textOnText(page, "main"), path).toEqual([]);
      expect(await textOnText(page, "header"), path).toEqual([]);
      expect(await sideScroll(page), path).toBeLessThanOrEqual(0);
      for (const remove of await page.getByRole("button", { name: /^Delete / }).all()) {
        const box = (await remove.boundingBox())!;
        expect(box.x + box.width, path).toBeLessThanOrEqual(viewport.width);
      }
      // Still sorted by a heading.
      const heading = page.getByRole("button", { name: path === "/teams" ? "Team" : "Teams", exact: true }).first();
      await heading.click();
      await expect(page.locator("th[aria-sort]").first()).toBeVisible();
    }
    // Our own designs, on Boards.
    await page.goto("/my-board");
    await expect(page.getByRole("button", { name: /^Use this design/ }).first()).toBeVisible();
    expect(await sideScroll(page), "/my-board").toBeLessThanOrEqual(0);
    // The profile window: every section readable, and Sign out and Close where a person can scroll to them.
    await page.getByRole("banner").getByRole("button", { name: "Your account" }).click();
    const profile = page.getByRole("dialog");
    await expect(profile.getByLabel("Name", { exact: true })).toBeVisible();
    for (const section of ["Profile", "Analytics", "Personalization", "Notifications", "Subscription", "Account"]) {
      await profile.getByRole("button", { name: section, exact: true }).click();
      const panel = profile.getByRole("region").first();
      await expect(panel, section).toBeVisible();
      expect((await panel.boundingBox())!.width, section).toBeGreaterThan(240);
      const cut = await profile.evaluate((dialog) => {
        const edge = dialog.getBoundingClientRect().right;
        return [...dialog.querySelectorAll("h2,h3,p,button,label")]
          .filter((el) => el.getBoundingClientRect().left + el.scrollWidth > edge)
          .map((el) => el.textContent);
      });
      expect(cut, section).toEqual([]);
    }
    for (const name of ["Sign out", "Close"]) {
      const reachable = await profile.getByRole("button", { name, exact: true }).evaluate((button) => {
        for (let box = button.parentElement; box; box = box.parentElement) {
          const style = getComputedStyle(box).overflowY;
          if (style === "auto" || style === "scroll") return true;
          if (style === "hidden" && button.getBoundingClientRect().bottom > box.getBoundingClientRect().bottom) return false;
        }
        return true;
      });
      expect(reachable, name).toBe(true);
    }
    await profile.getByRole("button", { name: "Close", exact: true }).click();
    await expect(profile).toHaveCount(0);
    await page.context().close();
  });
}
