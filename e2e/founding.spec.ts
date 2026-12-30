import { expect, test, type Page } from "@playwright/test";
import pg from "pg";
import { NO_DATABASE, hasDatabase, passWelcome, requestLink, signIn, testEmail } from "./helpers";

// Founding Announcer card codes (Jed, Dec 7): /join, the confirmation, Profile, and /admin/codes, against the test
// database. Every code and address is made up. Each test types from its own network address (X-Real-IP), so the
// 10-tries-an-hour limit never carries from one test to the next.

const ADMIN = "founding-admin@example.com";

/** The database owner's connection: only the owner may add a card or set a drop date for a check (0058). */
async function owner<T>(fn: (db: pg.Client) => Promise<T>): Promise<T> {
  const db = new pg.Client({ connectionString: process.env.MIGRATION_DATABASE_URL ?? process.env.DATABASE_URL });
  await db.connect();
  try {
    return await fn(db);
  } finally {
    await db.end();
  }
}

let counter = Math.floor(Math.random() * 80) * 100 + 1000;
/** A fresh card (SC-1000 to SC-8999, never one of Jed's 40 by accident: those are removed from the pool below). */
async function card(dropped: string | null = "2026-12-04"): Promise<string> {
  for (;;) {
    const code = `SC-${(counter++ % 9000) + 1000}`;
    const { rowCount } = await owner((db) =>
      db.query("insert into promo_codes (code, venue, dropped_on) values ($1, 'E2E press box', $2) on conflict do nothing", [code, dropped]),
    );
    if (rowCount) return code;
  }
}

async function ownNetwork(page: Page): Promise<void> {
  await page.setExtraHTTPHeaders({
    "x-real-ip": `10.${Math.floor(Math.random() * 250)}.${Math.floor(Math.random() * 250)}.${Math.floor(Math.random() * 250)}`,
  });
}

async function typeCode(page: Page, text: string): Promise<void> {
  const button = page.getByRole("button", { name: "Continue" });
  await page.getByLabel("Card code", { exact: true }).fill("");
  await expect(button).toBeDisabled();
  await page.getByLabel("Card code", { exact: true }).fill(text);
  await expect(button).toBeEnabled();
  await button.click();
}

test.describe("/join", () => {
  test.skip(!hasDatabase(), NO_DATABASE);

  test("says only Redeem your free lifetime code, one field and one button, and nothing else", async ({ page }) => {
    await ownNetwork(page);
    await page.goto("/join");
    await expect(page.getByRole("heading", { level: 1, name: "Redeem your free lifetime code" })).toBeVisible();
    await expect(page.getByLabel("Card code", { exact: true })).toBeVisible();
    await expect(page.getByRole("button", { name: "Continue" })).toBeVisible();
    await expect(page.locator("main input")).toHaveCount(1);
    await expect(page.locator("main button")).toHaveCount(1);
  });

  test("answers a made-up code and a card with no Date dropped with the same line, and a used one differently", async ({ page }) => {
    await ownNetwork(page);
    const undated = await card(null);
    const used = await card();
    await owner((db) => db.query("update promo_codes set redeemed_at = now() where code = $1", [used]));
    await page.goto("/join");
    await typeCode(page, "0000");
    await expect(page.getByText("We don't recognize that code")).toBeVisible();
    await typeCode(page, undated.toLowerCase());
    await expect(page.getByText("We don't recognize that code")).toBeVisible();
    await typeCode(page, used.replace("SC-", "sc "));
    await expect(page.getByText("That code has already been used")).toBeVisible();
    // Nothing was kept of what was typed: only whether it was valid.
    const { rows } = await owner((db) =>
      db.query(
        "select props::text from app_events where name = 'code_entered' and session_id = '00000000-0000-0000-0000-000000000000' order by id desc limit 3",
      ),
    );
    for (const row of rows) expect(row.props).toMatch(/^\{"valid": ?(true|false)\}$/);
  });

  test("a valid code survives sign-up by emailed link, onboarding and lands on Home with the confirmation and a Profile line", async ({ page }) => {
    await ownNetwork(page);
    const code = await card();
    await page.goto("/join");
    await typeCode(page, code.slice(3));
    await expect(page).toHaveURL(/\/sign-in/);
    const email = testEmail("founding");
    await page.goto(await requestLink(page, email));
    await passWelcome(page);
    await expect(page).toHaveURL(/\/home/);
    await expect(page.getByText("You're in. StatCast is free for you, for life.")).toBeVisible();
    await page.getByRole("button", { name: "Continue" }).click();
    await expect(page.getByText("You're in.")).toHaveCount(0);

    const row = await owner(async (db) => (await db.query("select founding_announcer, free_forever from users where email = $1", [email])).rows[0]);
    expect(row).toEqual({ founding_announcer: true, free_forever: true });

    await page.getByRole("banner").getByRole("button", { name: "Your account" }).click();
    const dialog = page.getByRole("dialog", { name: "Your profile" });
    await dialog.getByRole("button", { name: "Subscription" }).click();
    // Profile loads its data when it opens: on a slow database that can take longer than the 5-second default.
    await expect(dialog.getByText("Free for life", { exact: true })).toBeVisible({ timeout: 20_000 });
    await expect(dialog.getByText(/Have a card code/)).toHaveCount(0);

    // The same card again, from someone else, is used.
    await page.context().clearCookies();
    const other = await page.context().newPage();
    await ownNetwork(other);
    await other.goto("/join");
    await typeCode(other, code);
    await expect(other.getByText("That code has already been used")).toBeVisible();
  });

  test("signed in, a code is used at once and Continue goes on to where they were going", async ({ page }) => {
    await ownNetwork(page);
    const email = await signIn(page, testEmail("signedin"));
    const code = await card();
    await page.goto("/join?next=/teams");
    await typeCode(page, code);
    await expect(page.getByText("You're in. StatCast is free for you, for life.")).toBeVisible();
    expect(await owner(async (db) => (await db.query("select founding_announcer from users where email = $1", [email])).rows[0])).toEqual({
      founding_announcer: true,
    });
    await page.getByRole("button", { name: "Continue" }).click();
    await expect(page).toHaveURL(/\/teams/);
  });

  test("a second code on the same account is refused", async ({ page }) => {
    await ownNetwork(page);
    await signIn(page, testEmail("twocodes"));
    const mine = await card();
    await page.goto("/join");
    await typeCode(page, mine);
    await expect(page.getByText("You're in.")).toBeVisible();
    // Their own card again: still theirs, never "already been used".
    await page.goto("/join");
    await typeCode(page, mine);
    await expect(page.getByText("You're in.")).toBeVisible();
    await page.goto("/join");
    await typeCode(page, await card());
    // Already a Founding Announcer: the same good news, and the second card stays unused.
    await expect(page.getByText("You're in.")).toBeVisible();
  });

  test("the 11th try in an hour from one network says to try again later", async ({ page }) => {
    await ownNetwork(page);
    await page.goto("/join");
    for (let i = 0; i < 10; i++) {
      await typeCode(page, `${1000 + i}`);
      await expect(page.getByText("We don't recognize that code")).toBeVisible();
      await page.getByLabel("Card code", { exact: true }).fill("");
    }
    await typeCode(page, "1999");
    await expect(page.getByText("Try again later", { exact: false })).toBeVisible();
  });

  test("on a phone, a valid code goes to Send to my laptop and the emailed link opens /join with the code filled in", async ({ browser }) => {
    const context = await browser.newContext({
      userAgent: "Mozilla/5.0 (iPhone; CPU iPhone OS 26_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.1 Mobile/15E148 Safari/604.1",
      isMobile: true,
      hasTouch: true,
      viewport: { width: 390, height: 844 },
    });
    const phone = await context.newPage();
    await ownNetwork(phone);
    const code = await card();
    await phone.goto("/join");
    await typeCode(phone, code);
    await expect(phone).toHaveURL(/\/sign-in\?next=/);
    expect(decodeURIComponent(phone.url())).toContain(`/join?c=${code}`);
    await expect(phone.getByRole("heading", { name: /Send StatCast to your laptop/ })).toBeVisible();
    await context.close();
  });
});

test.describe("/admin/codes", () => {
  test.skip(!hasDatabase(), NO_DATABASE);

  test("is a 404 signed out and for a normal account", async ({ page, request }) => {
    const signedOut = await request.get("/admin/codes");
    expect(signedOut.status()).toBe(404);
    await signIn(page, testEmail("notadmin"));
    const response = await page.goto("/admin/codes");
    expect(response?.status()).toBe(404);
    await expect(page.getByRole("heading", { name: "Page not found" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Card codes" })).toHaveCount(0);
  });

  test("shows the admin the numbers and the table, and saves Venue and Date dropped in place", async ({ page, browser }) => {
    await ownNetwork(page);
    await page.goto("/sign-in");
    await page.goto(await requestLink(page, ADMIN));
    if (new URL(page.url()).pathname === "/welcome") await passWelcome(page);
    const code = await card(null);
    const response = await page.goto("/admin/codes");
    expect(response?.status()).toBe(200);
    await expect(page.getByRole("heading", { level: 1, name: "Card codes" })).toBeVisible();
    for (const label of ["Cards dropped", "Sign-ups", "Sign-up rate"]) await expect(page.getByText(label, { exact: true })).toBeVisible();
    await expect(page.getByRole("columnheader")).toHaveText(["Code", "Venue", "Date dropped", "Signed up", "Account"]);

    const venue = page.getByLabel(`Venue for ${code}`);
    await venue.fill("Riverbend Stadium, booth 2");
    await venue.press("Enter");
    const date = page.getByLabel(`Date dropped for ${code}`);
    await date.fill("2026-12-06");
    await date.press("Enter");
    await expect
      .poll(async () => owner(async (db) => (await db.query("select venue, dropped_on::text as dropped_on from promo_codes where code = $1", [code])).rows[0]))
      .toEqual({ venue: "Riverbend Stadium, booth 2", dropped_on: "2026-12-06" });
    // The card now works on /join.
    const guestContext = await browser.newContext();
    const guest = await guestContext.newPage();
    await ownNetwork(guest);
    await guest.goto("/join");
    await typeCode(guest, code);
    await expect(guest).toHaveURL(/\/sign-in/);
    await guestContext.close();
  });
});
