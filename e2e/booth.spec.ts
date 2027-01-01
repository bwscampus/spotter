import { expect, test, type Browser, type Page } from "@playwright/test";
import pg from "pg";
import data from "../lib/practice/basketball.json";
import { seedPractice } from "../scripts/seedPractice.mjs";
import { NO_DATABASE, hasDatabase, linkFor, requestLink, signIn, testEmail, openTile } from "./helpers";

// The booth-partner invite (SPEC, Booth Partner Invite; Jed, Dec 6), in two
// browsers on the made-up practice teams. The host starts a game and opens
// Invite: the link, and "Email it" written to the test outbox. The partner, a
// new account, opens the link signed out, signs in by email, gives only a
// name, joins and opens their own board. A tap on either board opens the tile
// on the other, with the partner mark; a close stays on its own board. The
// host's line says who joined. Remove sends the partner the pop-up and the
// link won't let them back in; a second partner sees "ended the game" when
// the host ends, Continue keeps their board, and Games keeps their completed
// row with no recap.

const ZONE = "America/Chicago";
test.use({ timezoneId: ZONE, viewport: { width: 1280, height: 800 } });

async function seed(email: string): Promise<Record<string, string>> {
  const db = new pg.Client({ connectionString: process.env.DATABASE_URL });
  await db.connect();
  try {
    const {
      rows: [{ id }],
    } = await db.query("select id from users where email = $1", [email]);
    return (await seedPractice(db, id, data, { timeZone: ZONE })).teams;
  } finally {
    await db.end();
  }
}

/** The board opens by itself: nobody here has one of their own to pick from. */
async function boardOpens(page: Page) {
  await expect(page.getByRole("button", { name: "Open Jaylen Pruitt" })).toBeVisible({ timeout: 30_000 });
}

/** A new account follows the link: signs in by email from the Join page, gives a name, joins, and lands on their board. */
async function joinAs(browser: Browser, link: string, name: string, { slowWifi = false } = {}): Promise<{ page: Page; email: string }> {
  const page = await (await browser.newContext({ timezoneId: ZONE, viewport: { width: 1280, height: 800 } })).newPage();
  const email = testEmail(name.split(" ")[0].toLowerCase());
  await page.goto(link);
  await expect(page.getByText("Dana Reyes invited you to call")).toBeVisible();
  await expect(page.getByRole("heading", { level: 1, name: "Kettle Creek Comets at Ashford Glen Falcons" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Sign in to join" })).toBeVisible();
  await page.goto(await requestLink(page, email));
  // A new partner gives only their name, then comes back to the invite.
  await expect(page).toHaveURL(/\/welcome(\?|$)/);
  await expect(page.getByText("Your name is all we need.")).toBeVisible();
  // Typed again until it holds: on CI's dev server the page can hydrate after the first fill and clear it.
  const continueButton = page.getByRole("button", { name: "Continue", exact: true });
  await expect(async () => {
    await page.getByLabel("Your name").fill(name);
    await expect(continueButton).toBeEnabled({ timeout: 1_000 });
  }).toPass({ timeout: 30_000 });
  await continueButton.click();
  await expect(page).toHaveURL(/\/join\//, { timeout: 30_000 });
  await expect(page.getByText(`Signed in as ${name}.`)).toBeVisible();
  if (slowWifi) {
    // The page is there to read before its code has arrived. A press that early used to go nowhere.
    await page.route("**/_next/static/**", async (route) => {
      await new Promise((resolve) => setTimeout(resolve, 2_000));
      await route.continue().catch(() => undefined);
    });
    await page.reload({ waitUntil: "commit" });
  }
  await page.getByRole("button", { name: "Join the game" }).click();
  await page.unroute("**/_next/static/**");
  await expect(page).toHaveURL(/\/games\/booth\/[0-9a-f-]+\/live$/, { timeout: 30_000 });
  await boardOpens(page);
  return { page, email };
}

/** What a board sends when its mic goes on or off. The mic itself needs the speech service, which a test account doesn't call. */
const sayMic = (page: Page, on: boolean) =>
  page.evaluate(async (on) => {
    const id = location.pathname.split("/")[2];
    const res = await fetch(`/api/booth/${id}/mic`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ on }) });
    if (!res.ok) throw new Error(String(res.status));
  }, on);

test.describe("Booth partner", () => {
  test.skip(!hasDatabase(), NO_DATABASE);

  test("invite, join, shared tiles, remove, and the host's end", async ({ page: host, browser }) => {
    test.setTimeout(240_000);

    // The host, named, with the practice teams, starts a game.
    const hostEmail = await signIn(host, testEmail("host"));
    const db = new pg.Client({ connectionString: process.env.DATABASE_URL });
    await db.connect();
    await db.query("update users set name = 'Dana Reyes' where email = $1", [hostEmail]);
    await db.end();
    const teams = await seed(hostEmail);
    await host.goto(`/games/start?home=${teams.falcons}&away=${teams.comets}`);
    await boardOpens(host);
    const gameId = new URL(host.url()).pathname.split("/")[2];

    // Invite: the link to copy, and "Email it" with the exact email, sent to the outbox.
    await host.goto(`/games/${gameId}/invite`);
    await expect(host.getByRole("heading", { level: 1, name: "Invite a partner" })).toBeVisible();
    const link = (await host.getByLabel("The game's link").textContent())!.trim();
    expect(link).toMatch(/\/join\/[A-Za-z0-9_-]{32}$/);
    const emailed = testEmail("invited");
    await host.getByRole("button", { name: "Email it" }).click();
    await host.getByLabel("Your partner's email").fill(emailed);
    await expect(host.getByTitle("The invite email")).toBeVisible();
    await host.getByRole("button", { name: "Send the email" }).click();
    await expect(host.getByText(`Sent to ${emailed}.`)).toBeVisible();
    expect(await linkFor(emailed, "invite")).toBe(link);

    // The partner joins; the host sees them on Invite, and back on the board, the line.
    const sam = await joinAs(browser, link, "Sam Ortiz");
    await host.reload();
    await expect(host.getByText("Sam Ortiz")).toBeVisible();
    await host.goto(`/games/${gameId}/live`);
    await boardOpens(host);
    // Each says what the other's mic is really doing (Jed, Dec 30): off, until it's turned on.
    await expect(host.getByText("Sam Ortiz joined, mic off")).toBeVisible({ timeout: 15_000 });
    await expect(sam.page.getByText("With Dana Reyes, mic off")).toBeVisible({ timeout: 15_000 });
    await sayMic(host, true);
    await expect(sam.page.getByText("With Dana Reyes, mic on")).toBeVisible({ timeout: 15_000 });
    await sayMic(host, false);
    await expect(sam.page.getByText("With Dana Reyes, mic off")).toBeVisible({ timeout: 15_000 });
    // The partner's board leaves rather than ends; the host's game is still live.
    await expect(sam.page.getByRole("button", { name: "Leave game" })).toBeVisible();

    // A tap on the host's board opens the tile on the partner's, marked; and back the other way.
    await openTile(host, "Jaylen Pruitt");
    const onSam = sam.page.getByRole("article", { name: "Jaylen Pruitt, open" });
    await expect(onSam).toBeVisible({ timeout: 10_000 });
    await expect(onSam.getByText("Opened by Dana")).toBeVisible();
    await sam.page.getByRole("button", { name: "Open Obinna Nwachukwu" }).click();
    const onHost = host.getByRole("article", { name: "Obinna Nwachukwu, open" });
    await expect(onHost).toBeVisible({ timeout: 10_000 });
    await expect(onHost.getByText("Opened by Sam")).toBeVisible();
    // A close stays on its own board.
    await sam.page.keyboard.press("Escape");
    await expect(sam.page.getByRole("article", { name: "Obinna Nwachukwu, open" })).toBeHidden();
    await expect(onHost).toBeVisible();

    // Remove: the partner hears it, can only close, and the link won't let them back in.
    await host.goto(`/games/${gameId}/invite`);
    await host.getByRole("button", { name: "Remove" }).click();
    await host.getByRole("button", { name: "Remove" }).click();
    await expect(host.getByText("No one has joined yet.", { exact: false })).toBeVisible();
    const removed = sam.page.getByRole("alertdialog");
    await expect(removed).toContainText("Dana Reyes removed you from this game.", { timeout: 15_000 });
    await expect(removed.getByRole("button", { name: "Continue" })).toHaveCount(0);
    await removed.getByRole("button", { name: "Close" }).click();
    await expect(sam.page).toHaveURL(/\/games$/);
    await sam.page.goto(link);
    await expect(sam.page.getByRole("heading", { name: "You were removed from this game" })).toBeVisible();

    // A second partner; the host ends the game; Continue keeps their board, alone.
    const lee = await joinAs(browser, link, "Lee Park", { slowWifi: true });
    await host.goto(`/games/${gameId}/live`);
    await boardOpens(host);
    await host.getByRole("button", { name: "End game" }).click();
    await host.getByRole("dialog", { name: "End this game?" }).getByRole("button", { name: "End game" }).click();
    await expect(host).toHaveURL(/\/recap$/, { timeout: 15_000 });
    const ended = lee.page.getByRole("alertdialog");
    await expect(ended).toContainText("Dana Reyes ended the game.", { timeout: 15_000 });
    await ended.getByRole("button", { name: "Continue" }).click();
    await expect(ended).toBeHidden();
    await lee.page.getByRole("button", { name: "Open Jaylen Pruitt" }).click();
    await expect(lee.page.getByRole("article", { name: "Jaylen Pruitt, open" })).toBeVisible();
    await lee.page.goto(link);
    await expect(lee.page.getByRole("heading", { name: "This game is over" })).toBeVisible();

    // Lee's Games keeps the game as completed, with no recap of its own.
    await lee.page.goto("/games");
    const completed = lee.page.getByRole("table", { name: /completed games/ });
    await expect(completed).toContainText("Kettle Creek Comets at Ashford Glen Falcons");
    await expect(completed).toContainText("As booth partner");
    await expect(completed.getByRole("link", { name: "Kettle Creek Comets at Ashford Glen Falcons" })).toHaveCount(0);
  });
});
