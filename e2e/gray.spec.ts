import { expect, test, type Page } from "@playwright/test";
import pg from "pg";
import data from "../lib/practice/basketball.json";
import { seedPractice } from "../scripts/seedPractice.mjs";
import { NO_DATABASE, fakeDeepgram, hasDatabase, signIn, smallText, testEmail } from "./helpers";

// Gray out when said (Jed, Jan 1): what the announcer says out loud goes the
// same light gray a click gives it, by itself. The words come from a stand-in
// for Deepgram; which words count is test/saidLines.test.ts. Every name and
// number is made up.

const ZONE = "America/Chicago";
test.use({ timezoneId: ZONE, viewport: { width: 1280, height: 800 } });
const GRAY = "rgb(125, 135, 151)";

/** The demo board in a sport, with the mic on. */
async function demo(page: Page, search: string) {
  const deepgram = await fakeDeepgram(page, { realTime: true });
  await page.goto(`/dev/styleguide/prep-board?voice=1&${search}`);
  await page.waitForFunction(() => {
    const board = document.querySelector("[data-live-board]");
    return board !== null && Object.keys(board).some((key) => key.startsWith("__reactProps"));
  });
  await page.getByRole("button", { name: "Turn on mic" }).click();
  await expect.poll(deepgram.open).toBe(true);
  return deepgram;
}

/** What's gray and on the screen now: each item's words, once. */
const gray = (page: Page) =>
  page.evaluate(() => [
    ...new Set(
      [...document.querySelectorAll<HTMLElement>("[data-live-board] [data-check][data-done]")]
        .filter((el) => el.getClientRects().length > 0)
        .map((el) => el.innerText.replace(/\s+/g, " ").trim()),
    ),
  ]);

const story = (page: Page, words: string) => page.locator("aside [data-story]", { hasText: words });
const tile = (page: Page, id: string) => page.locator(`[data-tile][data-player="${id}"]`).first();
const openFace = (page: Page, id: string) => tile(page, id).locator("[data-face=open]");

async function inMenu(page: Page, item: string) {
  await page.getByRole("button", { name: /^More/ }).click();
  await page.getByRole("menu").getByText(item).click();
  await page.keyboard.press("Escape");
}
const theSwitch = async (page: Page) => {
  await page.getByRole("button", { name: /^More/ }).click();
  const on = await page.getByRole("menuitemcheckbox", { name: "Gray out what I say" }).getAttribute("aria-checked");
  await page.keyboard.press("Escape");
  return on;
};

test("a stat said out loud goes gray on the tile and the side board, tonight's numbers don't, and nothing moves", async ({ page }) => {
  const deepgram = await demo(page, "sport=basketball");
  deepgram.say("here's bell at the line");
  await expect(tile(page, "w-3")).toHaveAttribute("data-open");
  const places = () =>
    page
      .locator("[data-live-board] :is([data-check], [data-tile], h2, h3)")
      .evaluateAll((all) => all.map((el) => Object.values(el.getBoundingClientRect().toJSON()).join()));
  const before = await places();
  deepgram.say("that's 17 points for bell tonight");
  deepgram.say("and bell has 17 already");
  deepgram.say("wolves lead 17 to 12");
  await page.waitForTimeout(200);
  expect(await gray(page)).toEqual([]);

  deepgram.say("he's averaging 17 a game");
  const leader = page.locator("aside[data-side=away] .pb-leads > div", { hasText: "Points" });
  await expect(leader).toHaveAttribute("data-done", "");
  await expect(openFace(page, "w-3").locator("[data-done]")).toHaveCount(1);
  await expect(openFace(page, "w-3").locator("[data-done]")).toHaveText("16.9");
  await expect(openFace(page, "w-3").locator("[data-done]")).toHaveCSS("color", GRAY);
  // The small tile's own numbers never do.
  await expect(page.locator("[data-face=rest] [data-done]")).toHaveCount(0);
  expect(await places()).toEqual(before);
  expect(await smallText(page)).toEqual([]);
});

test("after a long quiet stretch, the next line still counts", async ({ page }) => {
  const deepgram = await demo(page, "sport=basketball");
  // Longer than the app waits for an answer before it connects again (STALL_TIMEOUT_MS): Deepgram answers in silence too.
  await page.waitForTimeout(10_000);
  expect(deepgram.connections()).toBe(1);
  deepgram.say("bell is averaging 17 a game");
  await expect(page.locator("aside[data-side=away] .pb-leads > div", { hasText: "Points" })).toHaveAttribute("data-done", "");
});

test("a storyline and a team stat, split across results; only the headline counts", async ({ page }) => {
  const deepgram = await demo(page, "sport=basketball");
  deepgram.say("their last loss was december 5th at hilltop 61 to 58 for westview");
  await page.waitForTimeout(150);
  await expect(story(page, "Westview has won 7 straight")).not.toHaveAttribute("data-done");
  deepgram.say("the wolves have won");
  deepgram.say("7 straight");
  // Each result of the stand-in ends with a second's pause, as a breath would.
  await expect(story(page, "Westview has won 7 straight")).toHaveAttribute("data-done", "");
  await expect(page.locator("aside[data-side=away] .pb-nums > div", { hasText: "W7" })).toHaveAttribute("data-done", "");
  await expect(page.locator("aside[data-side=home] [data-done]")).toHaveCount(0);
});

test("team stats and leaders click gray and back; a click back holds until it's said again", async ({ page }) => {
  const deepgram = await demo(page, "sport=basketball");
  const ppg = page.locator("aside[data-side=home] .pb-nums > div", { hasText: "PPG" }).first();
  const leader = page.locator("aside[data-side=home] .pb-leads > div", { hasText: "Rebounds" });
  for (const item of [ppg, leader]) {
    await item.click();
    await expect(item).toHaveAttribute("data-done", "");
    await item.click();
    await expect(item).not.toHaveAttribute("data-done");
  }
  // No coach line, score by quarter, last games or schedule.
  await expect(page.locator(".pb-coach[data-check], [data-block=quarters] [data-check], [data-schedule-panel] [data-check]")).toHaveCount(0);

  // Words from before a click that brought something back don't count: these take as long to say as they do on a call.
  await page.waitForTimeout(3_500);
  deepgram.say("the cougars score 61.5 points a game");
  await expect(ppg).toHaveAttribute("data-done", "");
  await ppg.click();
  await expect(ppg).not.toHaveAttribute("data-done");
  // More words come, and the old ones are still in the window: they stay said.
  deepgram.say("this season and");
  deepgram.say("here they come");
  await page.waitForTimeout(1_500);
  await expect(ppg).not.toHaveAttribute("data-done");
  await page.waitForTimeout(3_500);
  deepgram.say("like we said the cougars score 61.5 points a game");
  await expect(ppg).toHaveAttribute("data-done", "");
});

test("what's said stays gray through Boxes, Rows, a flip and a resize of the board", async ({ page }) => {
  const deepgram = await demo(page, "sport=basketball");
  deepgram.say("westview has won 7 straight");
  deepgram.say("bell averaging 17 a game");
  const check = async () => {
    await expect(story(page, "Westview has won 7 straight")).toHaveAttribute("data-done", "");
    await expect(openFace(page, "w-3").locator("[data-done]")).toHaveText("16.9");
  };
  await check();
  await page.getByRole("button", { name: "Rows", exact: true }).click();
  await expect(page.locator("[data-live-board] [data-view=rows]").first()).toBeVisible();
  deepgram.say("bell again");
  await check();
  // And voice still works on the board as it's drawn now.
  deepgram.say("bell leads them with 5.1 rebounds a game");
  await expect(openFace(page, "w-3").locator("[data-done]")).toHaveText(["16.9", "5.1"]);
  await page.getByRole("button", { name: "Boxes", exact: true }).click();
  await page.getByRole("button", { name: "Flip teams" }).click();
  deepgram.say("bell");
  await expect(openFace(page, "w-3").locator("[data-done]")).toHaveText(["16.9", "5.1"]);
  deepgram.say("price is averaging 16.8 a game");
  await expect(openFace(page, "c-2").locator("[data-done]")).toHaveText("16.8");
});

test("number rows: a stat on an open row, and only there", async ({ page }) => {
  const deepgram = await demo(page, "sport=ice_hockey&rows=1");
  await expect(page.getByText("Listening", { exact: true })).toBeVisible();
  deepgram.say("cruz has 19 goals this season");
  await expect.poll(() => gray(page)).toContain("19 G");
  // The other rows' numbers are resting tiles': never gray (Jed, Jan 1).
  expect(await page.locator("[data-tile]:not([data-open]) [data-done]:visible").count()).toBe(0);
  deepgram.say("that's 2 goals tonight for cruz");
  await page.waitForTimeout(600);
  expect((await gray(page)).filter((words) => /^\d+ /.test(words))).toEqual(["19 G"]);
});

test("an uploaded board grays whatever it shows, by voice and by click", async ({ page }) => {
  const deepgram = await demo(page, "sport=baseball&yours=0");
  deepgram.say("castellanos comes in with an era of 0.70");
  await expect.poll(() => gray(page)).toContain("0.70");
  deepgram.say("mesa verde has won 8 straight");
  await expect.poll(async () => (await gray(page)).some((words) => words.startsWith("Mesa Verde has won 8 straight"))).toBe(true);
  deepgram.say("the coyotes are scoring 7.7 runs a game");
  await expect.poll(() => gray(page)).toContain("Runs a game 7.7");
  const won = page.locator("[data-check]:visible", { hasText: "Mesa Verde has won 8 straight" }).first();
  await won.click();
  await expect(won).not.toHaveAttribute("data-done");
});

test("football's two tabs: a player on the other one grays there, and keeps it", async ({ page }) => {
  const deepgram = await demo(page, "sport=football");
  const tabs = page.getByRole("button", { name: /ball$/ }).or(page.getByRole("tab", { name: /ball$/ }));
  deepgram.say("ellison comes in with 75 tackles this season");
  await expect(tile(page, "l-94")).toHaveAttribute("data-open");
  await expect.poll(() => page.locator("[data-player=l-94] [data-done]").evaluateAll((all) => all.map((el) => el.textContent))).toContain("75");
  expect(await tabs.count()).toBeGreaterThan(0);
  await page.locator("body").press("Tab");
  deepgram.say("ellison");
  await expect.poll(() => page.locator("[data-player=l-94] [data-done]").evaluateAll((all) => all.map((el) => el.textContent))).toContain("75");
  await expect.poll(() => gray(page)).toContain("75");
});

test("a storyline taken off the board isn't listened for; put back, it is", async ({ page }) => {
  const deepgram = await demo(page, "sport=basketball");
  const won = story(page, "Westview has won 7 straight");
  await won.dblclick();
  await expect(won).toHaveCount(0);
  deepgram.say("westview has won 7 straight");
  await page.waitForTimeout(200);
  await page.locator("[data-undo]").getByRole("button", { name: "Undo" }).click();
  await expect(won).toBeVisible();
  await expect(won).not.toHaveAttribute("data-done");
  await page.waitForTimeout(3_500);
  deepgram.say("so westview has won 7 straight");
  await expect(won).toHaveAttribute("data-done", "");
});

test("the switch: off, voice grays nothing, what's gray stays and clicks still work; this laptop remembers", async ({ page }) => {
  const deepgram = await demo(page, "sport=basketball");
  expect(await theSwitch(page)).toBe("true");
  deepgram.say("westview has won 7 straight");
  const won = story(page, "Westview has won 7 straight");
  await expect(won).toHaveAttribute("data-done", "");
  await inMenu(page, "Gray out what I say");
  expect(await theSwitch(page)).toBe("false");
  await expect(won).toHaveAttribute("data-done", "");
  deepgram.say("bell averaging 17 a game");
  await expect(tile(page, "w-3")).toHaveAttribute("data-open");
  await page.waitForTimeout(200);
  await expect(openFace(page, "w-3").locator("[data-done]")).toHaveCount(0);
  await openFace(page, "w-3").locator("[data-check]", { hasText: "16.9" }).click();
  await expect(openFace(page, "w-3").locator("[data-done]")).toHaveText("16.9");

  await page.reload();
  expect(await theSwitch(page)).toBe("false");
  await inMenu(page, "Gray out what I say");
  await page.reload();
  expect(await theSwitch(page)).toBe("true");
});

test.describe("on a real game", () => {
  test.skip(!hasDatabase(), NO_DATABASE);

  async function start(page: Page, name: string): Promise<{ teams: Record<string, string>; gameId: string }> {
    const email = await signIn(page, testEmail(name));
    const db = new pg.Client({ connectionString: process.env.DATABASE_URL });
    await db.connect();
    const { rows } = await db.query("select id from users where email = $1", [email]);
    const seeded = await seedPractice(db, rows[0].id, data, { timeZone: ZONE });
    await db.end();
    return seeded;
  }
  const listen = async (page: Page, deepgram: Awaited<ReturnType<typeof fakeDeepgram>>) => {
    // The first time, a screen about the mic comes up over the board by itself.
    await expect(async () => {
      const ask = page.getByRole("button", { name: "Turn on my mic" });
      // Already on from the last try, and slow to start listening (CI, Jan 1): only wait.
      if (!(await page.getByRole("button", { name: "Turn off mic" }).isVisible())) {
        await ((await ask.isVisible()) ? ask : page.getByRole("button", { name: "Turn on mic" })).click({ timeout: 1_000 });
      }
      await expect(page.locator("[data-listening]")).toBeVisible({ timeout: 3_000 });
    }).toPass({ timeout: 30_000 });
    await expect.poll(deepgram.open).toBe(true);
  };

  test("it lasts the game, through a reload and Refresh info, and what was clicked back stays back", async ({ page }) => {
    test.setTimeout(120_000);
    const logs: string[] = [];
    page.on("console", (message) => logs.push(message.text()));
    const sent: string[] = [];
    page.on("request", (request) => sent.push(`${request.url()} ${request.postData() ?? ""}`));
    const deepgram = await fakeDeepgram(page, { realTime: true });
    const { teams } = await start(page, "gray-game");
    await page.goto(`/games/start?home=${teams.falcons}&away=${teams.comets}`);
    await listen(page, deepgram);
    const won = story(page, "Won 9 straight at home");
    deepgram.say("pruitt brings it up");
    deepgram.say("he's averaging 19 a game");
    deepgram.say("and the falcons have won 9 straight at home");
    const pruitt = page.getByRole("article", { name: "Jaylen Pruitt, open" });
    // The stat, and the storyline it's the main point of.
    const ppg = ["Pruitt leads the Falcons at 19.0 points.", "19.0"].map((words) => new RegExp(`^${words}`));
    await expect(pruitt.locator("[data-done]")).toHaveText(ppg);
    await expect(won).toHaveAttribute("data-done", "");
    await won.click();
    await expect(won).not.toHaveAttribute("data-done");

    await page.reload();
    await listen(page, deepgram);
    await expect(won).toBeVisible();
    await expect(won).not.toHaveAttribute("data-done");
    await expect(page.locator("aside [data-done]").first()).toBeVisible();
    deepgram.say("pruitt");
    await expect(pruitt.locator("[data-done]")).toHaveText(ppg);

    await inMenu(page, "Refresh info");
    // It closes the open tiles and brings everything in again.
    await expect(pruitt).toBeHidden();
    await page.waitForTimeout(2_000);
    deepgram.say("pruitt again");
    await expect(pruitt.locator("[data-done]")).toHaveText(ppg);
    deepgram.say("falcons winners of 9 straight at home");
    await expect(won).toHaveAttribute("data-done", "");

    // Nothing said or grayed is logged or sent: nobody else is here, so not even an id.
    expect(logs.filter((line) => /averaging|straight|9 straight/i.test(line))).toEqual([]);
    expect(sent.filter((line) => /averaging|straight at home|\/said/i.test(line))).toEqual([]);
    const kept = await page.evaluate(() => JSON.stringify(localStorage));
    expect(kept).not.toMatch(/averaging|brings it up/i);
  });

  test("the test board grays too, and starts fresh after you leave", async ({ page }) => {
    test.setTimeout(120_000);
    const deepgram = await fakeDeepgram(page, { realTime: true });
    const { gameId } = await start(page, "gray-test-board");
    await page.goto(`/games/${gameId}/test-board`);
    await listen(page, deepgram);
    deepgram.say("the falcons have won 9 straight at home");
    const won = story(page, "Won 9 straight at home");
    await expect(won).toHaveAttribute("data-done", "");
    await page.reload();
    await expect(won).toBeVisible();
    await expect(won).not.toHaveAttribute("data-done");
  });
});
