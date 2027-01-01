import { expect, test, type Browser, type BrowserContext, type Page } from "@playwright/test";
import pg from "pg";
import data from "../lib/practice/basketball.json";
import { seedPractice } from "../scripts/seedPractice.mjs";
import { NO_DATABASE, fakeDeepgram, hasDatabase, signIn, testEmail } from "./helpers";

// Gray out when said, in a booth (Jed, Jan 1), on two laptops: what either
// announcer says goes gray on both boards, a click only on its own. Somebody
// who joins late or comes back gets everything said so far, but never what
// they clicked back themselves, and a board whose switch is off stays as it
// is. Only short ids cross. Made-up teams; a stand-in for Deepgram.

const ZONE = "America/Chicago";
const SIZE = { width: 1280, height: 800 };
test.use({ timezoneId: ZONE, viewport: SIZE });

const query = async (sql: string, values: unknown[]) => {
  const db = new pg.Client({ connectionString: process.env.DATABASE_URL });
  await db.connect();
  try {
    return (await db.query(sql, values)).rows;
  } finally {
    await db.end();
  }
};

type Laptop = { page: Page; deepgram: Awaited<ReturnType<typeof fakeDeepgram>>; posts: string[]; context: BrowserContext };

async function laptop(browser: Browser, name: string): Promise<Laptop & { email: string }> {
  const context = await browser.newContext({ timezoneId: ZONE, viewport: SIZE, permissions: ["microphone"] });
  const page = await context.newPage();
  const deepgram = await fakeDeepgram(page, { realTime: true });
  const posts: string[] = [];
  page.on("request", (request) => {
    if (request.url().endsWith("/said")) posts.push(request.postData() ?? "");
  });
  const email = await signIn(page, testEmail(name));
  // The local database (docs/DEV_NOTES.md) can stall when two laptops' queries and the seeding's transaction meet.
  await page.waitForLoadState("networkidle");
  return { page, deepgram, posts, context, email };
}

/** The host's game, and a partner already on it: how somebody joins is e2e/booth.spec.ts. */
async function booth(browser: Browser) {
  const host = await laptop(browser, "gray-host");
  const sam = await laptop(browser, "gray-sam");
  const [{ id }] = await query("update users set name = 'Dana Reyes' where email = $1 returning id", [host.email]);
  await query("update users set name = 'Sam Ortiz' where email = $1", [sam.email]);
  const db = new pg.Client({ connectionString: process.env.DATABASE_URL });
  await db.connect();
  const { teams } = await seedPractice(db, id, data, { timeZone: ZONE });
  await db.end();
  await host.page.goto(`/games/start?home=${teams.falcons}&away=${teams.comets}`);
  await expect(host.page.getByRole("button", { name: "Open Jaylen Pruitt" })).toBeVisible({ timeout: 30_000 });
  const gameId = new URL(host.page.url()).pathname.split("/")[2];
  return { host, sam, gameId };
}

/** Sam follows the link and joins. */
async function join({ host, sam, gameId }: Awaited<ReturnType<typeof booth>>) {
  const link = await host.context.newPage();
  await link.goto(`/games/${gameId}/invite`);
  const url = (await link.getByLabel("The game's link").textContent())!.trim();
  await link.close();
  await sam.page.goto(url);
  await sam.page.getByRole("button", { name: "Join the game" }).click();
  await expect(sam.page.getByRole("button", { name: "Open Jaylen Pruitt" })).toBeVisible({ timeout: 30_000 });
  await together(host, sam);
}
/** Each laptop's stream is up and knows the other is there. */
async function together(host: Laptop, sam: Laptop) {
  await expect(host.page.getByText(/Sam Ortiz joined/)).toBeVisible({ timeout: 20_000 });
  await expect(sam.page.getByText(/With Dana Reyes/)).toBeVisible({ timeout: 20_000 });
}

async function listen({ page, deepgram }: Laptop) {
  await expect(async () => {
    const ask = page.getByRole("button", { name: "Turn on my mic" });
    await ((await ask.isVisible()) ? ask : page.getByRole("button", { name: "Turn on mic" })).click({ timeout: 1_000 });
    await expect(page.locator("[data-listening]")).toBeVisible({ timeout: 3_000 });
  }).toPass({ timeout: 30_000 });
  await expect.poll(deepgram.open).toBe(true);
}

const story = ({ page }: Laptop, words: string) => page.locator("aside [data-story]", { hasText: words }).first();
const leader = ({ page }: Laptop, side: string, label: string) => page.locator(`aside[data-side=${side}] .pb-leads > div`, { hasText: label });
const isGray = (item: ReturnType<typeof story>) => expect(item).toHaveAttribute("data-done", "", { timeout: 10_000 });
const isNot = (item: ReturnType<typeof story>) => expect(item).not.toHaveAttribute("data-done");

const flipSwitch = async ({ page }: Laptop) => {
  await page.getByRole("button", { name: /^More/ }).click();
  await page.getByRole("menuitemcheckbox", { name: "Gray out what I say" }).click();
  await page.keyboard.press("Escape");
};

test.describe("gray out when said, in a booth", () => {
  test.skip(!hasDatabase(), NO_DATABASE);

  test("both directions, a partner who joins late, and a switch that's off", async ({ browser }) => {
    test.setTimeout(180_000);
    const both = await booth(browser);
    const { host, sam } = both;
    await listen(host);
    const won = "Won 9 straight at home";
    // Said before Sam is there, and one clicked: the click is never sent.
    host.deepgram.say("the falcons have won 9 straight at home");
    await isGray(story(host, won));
    await leader(host, "home", "Points").click();
    await isGray(leader(host, "home", "Points"));
    expect(host.posts).toEqual([]);

    await join(both);
    await isGray(story(sam, won));
    await isNot(leader(sam, "home", "Points"));

    // The host says it: gray on Sam's. Sam says it: gray on the host's.
    await listen(sam);
    host.deepgram.say("hargrove is averaging 22 points a game");
    await isGray(leader(host, "away", "Points"));
    await isGray(leader(sam, "away", "Points"));
    sam.deepgram.say("nguyen is averaging 5.5 assists a game");
    await isGray(leader(sam, "away", "Assists"));
    await isGray(leader(host, "away", "Assists"));

    // Sam's switch off: nothing said grays Sam's board, the host's or Sam's own. The host's still does.
    await flipSwitch(sam);
    host.deepgram.say("tuipulotu is averaging 9.5 rebounds a game");
    await isGray(leader(host, "away", "Rebounds"));
    sam.deepgram.say("pruitt averaging 4.8 assists a game");
    await isGray(leader(host, "home", "Assists"));
    await sam.page.waitForTimeout(1_000);
    await isNot(leader(sam, "away", "Rebounds"));
    await isNot(leader(sam, "home", "Assists"));
    // What was gray stays, and a click still works, on Sam's board alone.
    await isGray(leader(sam, "away", "Points"));
    await leader(sam, "home", "Rebounds").click();
    await isGray(leader(sam, "home", "Rebounds"));
    await host.page.waitForTimeout(500);
    await isNot(leader(host, "home", "Rebounds"));

    // Ids crossed, and nothing else did.
    const sent = [...host.posts, ...sam.posts].map((post) => JSON.parse(post));
    expect(sent.length).toBeGreaterThan(3);
    for (const { ids, ...rest } of sent) {
      for (const id of ids) expect(id).toMatch(/^[0-9a-z]{11}$/);
      expect(Object.keys(rest).sort()).toEqual(["ask", "past"]);
    }
  });

  test("a partner clicks something back, drops out and comes back: it stays back, and they get what they missed", async ({ browser }) => {
    test.setTimeout(180_000);
    const both = await booth(browser);
    const { host, sam } = both;
    await join(both);
    await listen(host);
    const won = "Won 9 straight at home";
    host.deepgram.say("the falcons have won 9 straight at home");
    await isGray(story(sam, won));
    await story(sam, won).click();
    await isNot(story(sam, won));
    await isGray(story(host, won));

    // Sam's wifi goes. The host keeps talking.
    await sam.context.setOffline(true);
    await sam.page.goto("about:blank").catch(() => undefined);
    await expect(host.page.getByText("Sam Ortiz left")).toBeVisible({ timeout: 20_000 });
    host.deepgram.say("hargrove is averaging 22 points a game");
    await isGray(leader(host, "away", "Points"));
    await sam.context.setOffline(false);
    await sam.page.goto(`/games/booth/${both.gameId}/live`);
    await expect(sam.page.getByRole("button", { name: "Open Jaylen Pruitt" })).toBeVisible({ timeout: 30_000 });
    await isGray(leader(sam, "away", "Points"));
    await isNot(story(sam, won));
    await isGray(story(host, won));

    // Said again, it may go gray again (Jed, Jan 1).
    await host.page.waitForTimeout(3_000);
    host.deepgram.say("like we said the falcons have won 9 straight at home");
    await isGray(story(sam, won));
  });
});
