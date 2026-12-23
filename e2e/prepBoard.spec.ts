import { expect, test, type Page } from "@playwright/test";
import pg from "pg";
import data from "../lib/practice/basketball.json";
import { seedPractice } from "../scripts/seedPractice.mjs";
import { NO_DATABASE, hasDatabase, signIn, testEmail } from "./helpers";

// The prep board (Jed, Dec 22) in a real browser: both views fit a laptop for
// every sport, open players and the order survive a switch, and a drag moves
// people cleanly, is saved, and comes back in both views and on paper.
// The rules without a browser are test/prepBoard.test.ts. Every name is made up.

const SPORTS = ["basketball", "baseball", "football", "volleyball", "ice_hockey"];
const DEMO = "/dev/styleguide/prep-board";

async function openDemo(page: Page, query: string) {
  await page.goto(`${DEMO}?${query}`);
  await expect(page.locator(".pb [data-tile]").first()).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
}

/** A team's players in the order they're seen: top to bottom, then left to right. */
const order = (page: Page, side = "away") =>
  page.evaluate(
    (s) =>
      [...document.querySelectorAll<HTMLElement>(`.pb-team[data-side=${s}] [data-tile]:not([data-off])`)]
        .map((el) => ({ key: el.dataset.key!, top: el.offsetTop, left: el.offsetLeft }))
        .sort((a, b) => a.top - b.top || a.left - b.left)
        .map((el) => el.key),
    side,
  );

/** A team's players in the order they're kept. An open box goes above its row's others, so what's seen can differ. */
const kept = (page: Page) =>
  page.locator(".pb-team[data-side=away] [data-tile]:not([data-off])").evaluateAll((els) => els.map((el) => (el as HTMLElement).dataset.key!));

/** Drags one tile onto another with the mouse, stopping before the drop when `hold`. */
async function drag(page: Page, from: string, to: string, hold = false) {
  const middle = async (key: string) => {
    const box = (await page.locator(`[data-key="${key}"]`).boundingBox())!;
    return [box.x + box.width / 2, box.y + Math.min(40, box.height / 2)] as const;
  };
  const [a, b] = [await middle(from), await middle(to)];
  await page.mouse.move(...a);
  await page.mouse.down();
  for (let i = 1; i <= 10; i++) await page.mouse.move(a[0] + ((b[0] - a[0]) * i) / 10, a[1] + ((b[1] - a[1]) * i) / 10);
  if (!hold) await page.mouse.up();
}

for (const sport of SPORTS)
  test(`${sport} fits 1440x900 in Boxes and Rows with no scrolling, nothing under 13px, nothing to fill in`, async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    for (const view of ["boxes", "rows"]) {
      await openDemo(page, `sport=${sport}&view=${view}`);
      await expect(page.locator(`[data-live-board] [data-view=${view}]`).first()).toBeVisible();
      const seen = await page.evaluate(() => {
        const text = (el: Element) => [...el.childNodes].some((n) => n.nodeType === Node.TEXT_NODE && n.textContent?.trim());
        return {
          page: document.documentElement.scrollHeight - innerHeight,
          panels: [...document.querySelectorAll(".pb-panel, .pb-rail")].map((el) => el.scrollHeight - el.clientHeight),
          small: [...document.querySelectorAll(".pb *, .pb-rail *")].filter((el) => text(el) && parseFloat(getComputedStyle(el).fontSize) < 13).length,
          cut: [...document.querySelectorAll(".pb-last")]
            .filter((el) => el.getClientRects().length && el.scrollWidth > el.clientWidth + 1)
            .map((el) => {
              // By how much, and each letter's width: a name cut on one computer only is a font drawn differently there.
              const letter = document.createRange();
              const widths = [...el.textContent!].map((_, i) => {
                letter.setStart(el.firstChild!, i);
                letter.setEnd(el.firstChild!, i + 1);
                return letter.getBoundingClientRect().width.toFixed(2);
              });
              const { fontSize, fontFamily, textRendering } = getComputedStyle(el);
              const faces = [...document.fonts]
                .filter((f) => fontFamily.includes(f.family.replace(/"/g, "")))
                .map((f) => `${f.family} ${f.weight} ${f.status}`);
              return `${el.textContent}: ${el.scrollWidth}px in ${el.clientWidth}px at ${fontSize} ${textRendering} (${widths.join(" ")}; ${faces.join(", ")})`;
            }),
          fields: document.querySelectorAll(".pb input, .pb textarea, .pb svg, .pb canvas, .pb-rail input, .pb-rail svg").length,
          stories: document.querySelectorAll(".pb-rail [data-story]").length,
          // Without it Linux rounds each letter to a whole pixel (prep.css), and a button drops it unless told not to.
          rounded: [...document.querySelectorAll(".pb-last")].filter((el) => getComputedStyle(el).textRendering !== "geometricprecision").length,
        };
      });
      expect(seen, `${sport} ${view}`).toMatchObject({ small: 0, cut: [], rounded: 0, fields: 0, stories: 8 });
      expect(seen.page).toBeLessThanOrEqual(0);
      for (const over of seen.panels) expect(over, `${sport} ${view} panels ${seen.panels}`).toBeLessThanOrEqual(1);
    }
  });

test("Boxes | Rows keeps who is open, the order and what's checked off", async ({ page }) => {
  await openDemo(page, "sport=basketball&view=boxes&open=1");
  const opened = () => page.locator("[data-tile][data-open]").evaluateAll((els) => els.map((el) => el.getAttribute("data-player")).sort());
  await expect(page.locator("[data-tile][data-open]")).toHaveCount(2);
  const [open, first] = [await opened(), await kept(page)];
  await page.locator("[data-story]").first().click();
  const [last, to] = [first.at(-1)!, first[0]];
  await page.locator(`[data-key="${last}"]`).scrollIntoViewIfNeeded();
  await drag(page, last, first.at(-3)!);
  const moved = await kept(page);
  expect(moved).not.toEqual(first);
  expect(moved).toContain(to);
  await page.getByRole("button", { name: "Rows", exact: true }).click();
  await expect(page.locator("[data-live-board] [data-view=rows]").first()).toBeVisible();
  expect(await opened()).toEqual(open);
  expect(await kept(page)).toEqual(moved);
  await expect(page.locator("[data-story]").first()).toHaveAttribute("data-done", "");
});

test("a drag lifts one player, slides the rest by transform alone, and settles where it was dropped", async ({ page }) => {
  await openDemo(page, "sport=baseball&view=rows");
  const before = await order(page);
  await drag(page, before[5], before[1], true);
  const held = page.locator(`[data-key="${before[5]}"]`);
  await expect(held).toHaveAttribute("data-lifted", "");
  const running = await page.evaluate(() =>
    document.getAnimations().map((a) => ({
      ms: Number(a.effect?.getTiming().duration),
      props: [...new Set((a.effect as KeyframeEffect).getKeyframes().flatMap((k) => Object.keys(k)))].filter((k) => !/offset|easing|composite/i.test(k)),
    })),
  );
  for (const a of running) {
    expect(a.props).toEqual(["transform"]);
    expect(a.ms).toBeGreaterThanOrEqual(150);
    expect(a.ms).toBeLessThanOrEqual(200);
  }
  await page.mouse.up();
  await expect(page.locator("[data-lifted]")).toHaveCount(0);
  const after = await order(page);
  expect(after.slice(0, 6)).toEqual([before[0], before[5], before[1], before[2], before[3], before[4]]);
  // The batting order is renumbered, and the drop opened nobody.
  await expect(held.locator("[data-face=rest] .pb-no small")).toHaveText("2");
  await expect(page.locator("[data-tile][data-open]")).toHaveCount(0);
});

test.describe("with reduced motion", () => {
  test.use({ reducedMotion: "reduce" });
  test("players move at once, with no animation", async ({ page }) => {
    await openDemo(page, "sport=basketball&view=boxes");
    const before = await order(page);
    await drag(page, before[4], before[0], true);
    expect(await page.evaluate(() => document.getAnimations().length)).toBe(0);
    await page.mouse.up();
    expect(await page.evaluate(() => document.getAnimations().length)).toBe(0);
    expect((await order(page))[0]).toBe(before[4]);
  });
});

test("keys pick up, move, drop and put back", async ({ page }) => {
  await openDemo(page, "sport=basketball&view=rows");
  const before = await order(page);
  const second = page.locator(`[data-key="${before[1]}"] [data-face=rest]`);
  // The page may still be waking up on the first press.
  await expect(async () => {
    await second.focus();
    await page.keyboard.press("Space");
    await expect(page.locator("[data-lifted]")).toHaveCount(1, { timeout: 500 });
  }).toPass();
  await page.keyboard.press("ArrowUp");
  await page.keyboard.press("Space");
  const after = await order(page);
  expect(after.slice(0, 2)).toEqual([before[1], before[0]]);
  await expect(second).toBeFocused();
  await page.keyboard.press("Space");
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("Escape");
  expect(await order(page)).toEqual(after);
  await expect(page.locator("[data-lifted]")).toHaveCount(0);
});

test("an order that didn't save is said beside the bottom bar's own line, for the team it was", async ({ page }) => {
  await openDemo(page, "sport=basketball&view=rows&save=no");
  const before = await order(page);
  await drag(page, before[2], before[0]);
  const bar = page.getByRole("contentinfo", { name: "What the mic hears" });
  const team = (await page.locator(".pb-team[data-side=away]").getAttribute("aria-label"))!;
  await expect(bar.getByRole("alert")).toContainText("Order not saved");
  expect(team).toContain((await bar.getByRole("alert").textContent())!.match(/saved: (.+?)\./)![1]);
  await expect(bar).toContainText("Turn on the mic");
});

test("a board of your own is offered after the built-in one", async ({ page }) => {
  await page.goto(`${DEMO}?sport=basketball&own=1`);
  await expect(page.getByRole("heading", { level: 1, name: "Pick your basketball board" })).toBeVisible();
  await expect(page.getByRole("button", { name: /StatCast board|Old sheet|Playoff/ }).first()).toContainText("StatCast board");
});

test.describe("saved", () => {
  test.skip(!hasDatabase(), NO_DATABASE);

  test("a drag is kept for the game: after a reload, in both views, and on paper", async ({ page }) => {
    test.setTimeout(120_000);
    const email = await signIn(page, testEmail("board-order"));
    const db = new pg.Client({ connectionString: process.env.DATABASE_URL });
    await db.connect();
    try {
      const { rows } = await db.query("select id from users where email = $1", [email]);
      const { teams } = await seedPractice(db, rows[0].id, data, { timeZone: "America/Chicago" });
      await page.goto(`/games/start?home=${teams.falcons}&away=${teams.comets}`);
      const url = /\/games\/([0-9a-f-]+)\/live$/;
      await expect(page).toHaveURL(url);
      const game = page.url().match(url)![1];
      await expect(page.locator(".pb [data-tile]").first()).toBeVisible();

      const before = await order(page);
      await drag(page, before.at(-1)!, before[0]);
      const after = await order(page);
      expect(after[0]).toBe(before.at(-1));
      const saved = async () => (await db.query("select sections from board_orders where game_id = $1", [game])).rows;
      await expect.poll(async () => (await saved()).length).toBe(1);

      await page.reload();
      await expect(page.locator(".pb [data-tile]").first()).toBeVisible();
      expect(await order(page)).toEqual(after);
      await page.getByRole("button", { name: "Rows", exact: true }).click();
      expect(await order(page)).toEqual(after);

      await page.goto(`/games/${game}/print`);
      const printed = page.locator("[data-print-pages] [data-sheet]").first().locator("[data-print-player]").first();
      await expect(printed).toHaveAttribute("data-print-player", after[0].split(":")[0]);
    } finally {
      await db.end();
    }
  });
});
