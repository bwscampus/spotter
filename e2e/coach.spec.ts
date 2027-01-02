import { expect, test, type Page } from "@playwright/test";
import { cutWords, fakeDeepgram } from "./helpers";

// A coach's name said out loud (Jed, Jan 2): "if a coach's name is said and there is more info on them, their card should enlarge
// (but only if there is more info on them. If not, it should just slightly highlight on the edges)." The real live screen with
// made-up teams, and Deepgram's words sent by hand. What it hears and doesn't: test/coachSaid.test.ts.

const coach = (page: Page, side: string) => page.locator(`.pb-coach[data-coach=${side}]`);
const more = (page: Page, side: string) => coach(page, side).locator("li");

async function listening(page: Page, query: string, size = { width: 1280, height: 800 }) {
  await page.setViewportSize(size);
  const deepgram = await fakeDeepgram(page);
  await page.goto(`/dev/styleguide/prep-board?${query}`);
  await expect(page.locator("[data-tile]").first()).toBeVisible();
  // Until React has the page and the board has stopped moving: a late font arranges it again.
  await page.waitForFunction(() => Object.keys(document.querySelector("[data-live-board]") ?? {}).some((key) => key.startsWith("__reactProps")));
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(300);
  await page.getByRole("button", { name: "Turn on mic" }).click();
  await expect.poll(deepgram.open).toBe(true);
  return deepgram;
}
const height = async (page: Page, side: string) => (await coach(page, side).boundingBox())!.height;

/** Players past the bottom of their panel, and words cut anywhere on the board. */
async function whole(page: Page) {
  const past = () =>
    page.evaluate(() =>
      [...document.querySelectorAll(".pb-panel")].flatMap((panel) =>
        [...panel.querySelectorAll("[data-tile]")]
          .filter((tile) => tile.getBoundingClientRect().bottom > panel.getBoundingClientRect().bottom + 1)
          .map((tile) => tile.textContent),
      ),
    );
  await expect.poll(past).toEqual([]);
  await expect.poll(() => cutWords(page, "[data-live-board]")).toEqual([]);
}

for (const view of ["boxes", "rows"])
  for (const size of [
    { width: 1280, height: 800 },
    { width: 1366, height: 650 },
    { width: 1440, height: 900 },
  ])
    test(`${view} at ${size.width}x${size.height}: what else is known shows only once the coach is named, and everyone still fits`, async ({ page }) => {
      const deepgram = await listening(page, `sport=basketball&view=${view}`, size);
      await expect(more(page, "away")).toBeHidden();
      await expect(more(page, "home")).toBeHidden();
      const resting = await height(page, "away");
      deepgram.say("a word with coach whitlow");
      await expect(more(page, "away")).toBeVisible();
      await expect(more(page, "away")).toHaveText("Whitlow is 2 wins from a 20-win season");
      await expect(more(page, "home")).toBeHidden();
      expect(await height(page, "away")).toBeGreaterThan(resting * 2);
      await whole(page);
      // The other coach takes its place.
      deepgram.say("and marcus tillery answers");
      await expect(more(page, "home")).toBeVisible();
      await expect(more(page, "away")).toBeHidden();
      expect(await height(page, "away")).toBe(resting);
      await whole(page);
    });

test("with nothing more to say, the line only gets an edge: nothing on the board moves", async ({ page }) => {
  const deepgram = await listening(page, "sport=ice_hockey&view=boxes");
  const sides = await page
    .locator(".pb-coach[data-coach]:not([data-more])")
    .evaluateAll((els) => els.map((el) => [(el as HTMLElement).dataset.coach!, el.querySelector("b")!.textContent!]));
  expect(sides.length).toBeGreaterThan(0);
  const [side, name] = sides[0];
  const places = () => page.locator("[data-tile], .pb-coach").evaluateAll((els) => els.map((el) => JSON.stringify(el.getBoundingClientRect())));
  const before = await places();
  const edge = () => coach(page, side).evaluate((el) => getComputedStyle(el).boxShadow);
  expect(await edge()).toBe("none");
  deepgram.say(`coach ${name.split(" ").at(-1)!.toLowerCase()} is up`);
  await expect.poll(edge).toContain("inset");
  expect(await places()).toEqual(before);
});

test("another name, Esc or a click puts it back, and Esc leaves the players' tiles open", async ({ page }) => {
  const deepgram = await listening(page, "sport=basketball&names=1");
  const open = page.locator(".pb [data-tile][data-open]");
  deepgram.say("price on the drive");
  await expect(open).toHaveCount(1);
  deepgram.say("coach whitlow wants a timeout");
  await expect(more(page, "away")).toBeVisible();
  await expect(open).toHaveCount(1);
  await page.keyboard.press("Escape");
  await expect(more(page, "away")).toBeHidden();
  await expect(open).toHaveCount(1);
  deepgram.say("whitlow gets one");
  await expect(more(page, "away")).toBeVisible();
  // A player who's already open is another name too.
  deepgram.say("price brings it up");
  await expect(more(page, "away")).toBeHidden();
  deepgram.say("dana whitlow again");
  await expect(more(page, "away")).toBeVisible();
  deepgram.say("nwosu from deep");
  await expect(open).toHaveCount(2);
  await expect(more(page, "away")).toBeHidden();
  deepgram.say("coach whitlow");
  await expect(more(page, "away")).toBeVisible();
  await coach(page, "away").click();
  await expect(more(page, "away")).toBeHidden();
  await expect(open).toHaveCount(2);
});

test("with three players open on a full bench the coach still shows when named, and nothing is cut", async ({ page }) => {
  const deepgram = await listening(page, "sport=basketball&names=1&size=20", { width: 1280, height: 680 });
  await page.locator(".pb-team[data-side=away] [data-tile]").evaluateAll((tiles) => {
    for (const i of [0, 4, 8]) tiles[i].querySelector<HTMLElement>("[data-face=rest]")!.click();
  });
  await expect(coach(page, "away")).toBeHidden();
  deepgram.say("coach whitlow");
  await expect(more(page, "away")).toBeVisible();
  await expect(page.locator(".pb [data-tile][data-open]")).toHaveCount(3);
  await whole(page);
  await page.keyboard.press("Escape");
  await expect(coach(page, "away")).toBeHidden();
});

test("a first guess opens it once, a later guess doesn't bring it back after Esc, and a wrong guess is taken back", async ({ page }) => {
  const deepgram = await listening(page, "sport=basketball");
  deepgram.say("coach whitlow", false);
  await expect(more(page, "away")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(more(page, "away")).toBeHidden();
  deepgram.say("coach whitlow wants", false);
  deepgram.say("coach whitlow wants a timeout");
  await expect(page.locator("[data-heard]")).toContainText("timeout");
  await expect(more(page, "away")).toBeHidden();
  deepgram.say("coach whitlow", false);
  await expect(more(page, "away")).toBeVisible();
  deepgram.say("coach wants two");
  await expect(more(page, "away")).toBeHidden();
});

test("number rows open the coach's card too", async ({ page }) => {
  const deepgram = await listening(page, "sport=basketball&rows=1");
  deepgram.say("coach whitlow");
  await expect(more(page, "away")).toBeVisible();
});

test("an uploaded board's coach gets the edge, and nothing moves", async ({ page }) => {
  const deepgram = await listening(page, "sport=football&yours=0");
  const marked = page.locator("[data-coach]:not(.pb-coach)");
  expect(await marked.count()).toBeGreaterThan(0);
  const places = () => page.locator("[data-tile], [data-coach]").evaluateAll((els) => els.map((el) => JSON.stringify(el.getBoundingClientRect())));
  const before = await places();
  const name = await marked.first().textContent();
  const last = name!.match(/(Whitlow|Tillery|Farrow|Whitcomb|Prewitt|Aldana|Kaneshiro|Barrett|Vanek|Sorley)/)![1];
  deepgram.say(`coach ${last.toLowerCase()}`);
  // Folded to its heading or not, something on screen has the edge.
  const edged = () =>
    page.locator("[data-coach][data-said], .yb-info[data-more]:has([data-said])").evaluateAll(
      (els) =>
        els.filter((el) => {
          const style = getComputedStyle(el);
          return el.checkVisibility() && el.getBoundingClientRect().height > 8 && (style.outlineStyle === "solid" || style.boxShadow.includes("inset"));
        }).length,
    );
  await expect.poll(edged).toBeGreaterThan(0);
  expect(await places()).toEqual(before);
  // Flipped, the edge doesn't stay behind on the other team's coach.
  await page.getByRole("button", { name: "Flip teams" }).click();
  await expect(page.locator("[data-said]")).toHaveCount(0);
});

test("a player called by number just before the coach opens without closing the coach's card", async ({ page }) => {
  const deepgram = await listening(page, "sport=basketball&names=1");
  const open = page.locator(".pb [data-tile][data-open]");
  deepgram.say("number 11 to coach whitlow", false);
  await expect(more(page, "away")).toBeVisible();
  deepgram.say("number 11 to coach whitlow");
  await expect(page.locator("[data-heard]")).toContainText("whitlow");
  await expect(open.filter({ hasText: "Okafor" })).toHaveCount(1);
  await expect(more(page, "away")).toBeVisible();
  // And one named after the coach does.
  deepgram.say("coach whitlow watches price");
  await expect(open.filter({ hasText: "Price" })).toHaveCount(1);
  await expect(more(page, "away")).toBeHidden();
});

test("a player named after the coach is the last name said, though the settled words bring only the coach", async ({ page }) => {
  const deepgram = await listening(page, "sport=basketball&names=1");
  const price = page.locator(".pb [data-tile][data-open]").filter({ hasText: "Price" });
  deepgram.say("whitlow watches price", false);
  await expect(price).toHaveCount(1);
  deepgram.say("whitlow watches price");
  await page.waitForTimeout(300);
  await expect(more(page, "away")).toBeHidden();
  await expect(price).toHaveCount(1);
  // With a number too, and with the coach's card up from before.
  deepgram.say("coach whitlow", false);
  await expect(more(page, "away")).toBeVisible();
  deepgram.say("coach whitlow wants nwosu number 13");
  await expect(page.locator(".pb [data-tile][data-open]")).toHaveCount(2);
  await page.waitForTimeout(200);
  await expect(more(page, "away")).toBeHidden();
});

for (const size of [
  { width: 1280, height: 800 },
  { width: 1440, height: 900 },
])
  test(`a long name at ${size.width}: the card has the whole name, the record and the years`, async ({ page }) => {
    const deepgram = await listening(page, "sport=basketball", size);
    await coach(page, "away").evaluate((el) => {
      const parts = el.querySelectorAll("p > span");
      parts[0].querySelector("b")!.textContent = "Alexandra Hollingsworth-Dray";
      parts[1].textContent = "174-150";
      parts[2].textContent = "13th season";
    });
    deepgram.say("coach whitlow");
    await expect(more(page, "away")).toBeVisible();
    const outside = await coach(page, "away").evaluate((el) => {
      const card = el.getBoundingClientRect();
      return [...el.querySelectorAll("p > span, p b, li")]
        .filter((part) => {
          const r = part.getBoundingClientRect();
          return r.right > card.right + 1 || r.bottom > card.bottom + 1 || r.left < card.left - 1;
        })
        .map((part) => part.textContent);
    });
    expect(outside).toEqual([]);
    await whole(page);
  });
