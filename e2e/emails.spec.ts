import { expect, test } from "@playwright/test";
import pg from "pg";
import { E2E_CRON_SECRET } from "../playwright.config";
import { NO_DATABASE, hasDatabase, linkFor, signIn, testEmail } from "./helpers";

// Game-day emails end to end (Jed, Dec 6) against the test database: the
// scheduled job's door, the 90-minute email for a game about to start (written
// to the outbox, never sent), its one-click "Turn off" link and "Turn back
// on", a mail app's own Unsubscribe button, and a link that doesn't work.
// Every name and address is made up.

async function withDb<T>(fn: (db: pg.Client) => Promise<T>): Promise<T> {
  const db = new pg.Client({ connectionString: process.env.DATABASE_URL });
  await db.connect();
  try {
    return await fn(db);
  } finally {
    await db.end();
  }
}

/** A game between two new teams starting in an hour, scheduled two days ago. */
async function gameInAnHour(email: string): Promise<void> {
  await withDb(async (db) => {
    const {
      rows: [{ id: owner }],
    } = await db.query("select id from users where email = $1", [email]);
    const team = async (school: string, mascot: string) =>
      (
        await db.query(
          "insert into rosters (owner_id, school, mascot, sport, season, roster_key) values ($1, $2, $3, 'basketball', '2026-27', $4) returning id",
          [owner, school, mascot, `${school.toLowerCase()}|basketball`],
        )
      ).rows[0].id as string;
    const home = await team("Harbor Point", "Mariners");
    const away = await team("Linden Grove", "Lions");
    const {
      rows: [{ id }],
    } = await db.query(
      `insert into called_games (owner_id, status, started_at, game_date, home_roster_id, away_roster_id, sport, starts_at, time_zone)
       values ($1, 'draft', null, current_date, $2, $3, 'basketball', now() + interval '1 hour', 'America/Chicago') returning id`,
      [owner, home, away],
    );
    await db.query("update called_games set scheduled_at = now() - interval '2 days' where id = $1", [id]);
  });
}

const switches = (email: string) =>
  withDb(
    async (db) =>
      (await db.query("select reminder_emails, recap_emails, tips_emails from users where email = $1", [email])).rows[0] as {
        reminder_emails: boolean;
        recap_emails: boolean;
        tips_emails: boolean;
      },
  );

test.describe("game-day emails", () => {
  test.skip(!hasDatabase(), NO_DATABASE);

  test("the job's door is shut without the secret", async ({ request }) => {
    expect((await request.post("/api/cron/emails")).status()).toBe(404);
    expect((await request.post("/api/cron/emails", { headers: { Authorization: "Bearer not-the-secret-not-the-secret-not-the-secret" } })).status()).toBe(404);
    expect((await request.get("/api/cron/emails")).status()).toBe(405);
  });

  test("the 90-minute email goes once, and its link turns reminders off and back on", async ({ page, request }) => {
    const email = await signIn(page, testEmail("emails"));
    await gameInAnHour(email);

    const run = await request.post("/api/cron/emails", { headers: { Authorization: `Bearer ${E2E_CRON_SECRET}` } });
    expect(run.status()).toBe(200);
    expect(await run.json()).toMatchObject({ ok: true });
    const link = await linkFor(email, "pre_game");
    expect(link).toMatch(/\/unsubscribe\?t=/);

    // A second run sends nothing more to this account.
    await request.post("/api/cron/emails", { headers: { Authorization: `Bearer ${E2E_CRON_SECRET}` } });
    const { readFileSync } = await import("node:fs");
    const { EMAIL_OUTBOX } = await import("../playwright.config");
    const mine = readFileSync(EMAIL_OUTBOX, "utf8")
      .trim()
      .split("\n")
      .map((line) => JSON.parse(line) as { kind: string; to: string; subject?: string })
      .filter((sent) => sent.to === email && sent.kind === "pre_game");
    expect(mine).toHaveLength(1);
    expect(mine[0].subject).toMatch(/^(Tonight|Today), Linden Grove at Harbor Point$/);

    // A GET of the mail app's address (a link scanner, or a mail app that opens it in a browser) changes nothing and goes to the page.
    const opened = await request.get(link.replace("/unsubscribe?", "/api/unsubscribe?"), { maxRedirects: 0 });
    expect(opened.status()).toBe(303);
    expect(opened.headers().location).toBe(link);
    expect((await switches(email)).reminder_emails).toBe(true);

    await page.goto(link);
    await expect(page.getByRole("heading", { name: "Reminder emails are off" })).toBeVisible();
    await expect.poll(async () => (await switches(email)).reminder_emails).toBe(false);
    await page.getByRole("button", { name: "Turn back on" }).click();
    await expect(page.getByRole("heading", { name: "Reminder emails are on again" })).toBeVisible();
    expect((await switches(email)).reminder_emails).toBe(true);
    // A refresh, or the browser bringing its tabs back tomorrow, doesn't turn them off again.
    await page.reload();
    await expect(page.getByRole("heading", { name: "Reminder emails are on again" })).toBeVisible();
    expect((await switches(email)).reminder_emails).toBe(true);

    // The internet drops: the link is fine, and the page says what's wrong and has a way to finish.
    await page.route("**/api/unsubscribe", (route) => route.abort());
    await page.goto(link);
    await expect(page.getByRole("heading", { name: "Those emails are still on" })).toBeVisible();
    await page.unroute("**/api/unsubscribe");
    await page.getByRole("button", { name: "Try again" }).click();
    await expect(page.getByRole("heading", { name: "Reminder emails are off" })).toBeVisible();
    await expect.poll(async () => (await switches(email)).reminder_emails).toBe(false);

    // A mail app's own Unsubscribe button (RFC 8058) posts with the token in the address.
    const token = new URL(link).searchParams.get("t")!;
    const oneClick = await request.post(`/api/unsubscribe?t=${encodeURIComponent(token)}`, {
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      data: "List-Unsubscribe=One-Click",
    });
    expect(oneClick.status()).toBe(200);
    expect(await switches(email)).toEqual({ reminder_emails: false, recap_emails: true, tips_emails: true });
  });

  test("a link that's been changed doesn't work", async ({ page }) => {
    await page.goto("/unsubscribe?t=00000000-0000-4000-8000-000000000000.r.AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA");
    await expect(page.getByRole("heading", { name: "That link doesn’t work" })).toBeVisible();
    await expect(page.getByRole("link", { name: "Sign in" })).toBeVisible();
  });
});
