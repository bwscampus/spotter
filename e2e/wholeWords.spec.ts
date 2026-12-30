import { expect, test, type Page } from "@playwright/test";
import { compose } from "@/lib/yourBoard/compose";
import { ALL_PRESETS } from "@/lib/yourBoard/presets";
import { cutWords } from "./helpers";

// Jed, Dec 30: "nothing cuts words off. We have a big problem with this. Just
// add other rows and let tiles wrap." Every board, with the longest names a
// roster is likely to have, at the smallest laptop size: no word is ever partly
// shown. A whole item may be left out of a short box; it's on the open tile.

const closeMicScreen = (page: Page) => page.evaluate(() => document.querySelector<HTMLElement>('[role=dialog] [aria-label="Close"]')?.click());

/** The page is up and its code has arranged the board: its own buttons are off until then. */
const drawn = (page: Page) => expect(page.getByRole("button", { name: "Flip teams" })).toBeEnabled({ timeout: 20_000 });

/** Opens two players who rest on the board, one near each end. */
const openTwo = (page: Page) =>
  page.evaluate(() => {
    const faces = [...document.querySelectorAll<HTMLElement>("[data-tile]:not([data-off]) [data-face=rest]")].filter((el) => el.getClientRects().length);
    faces[2]?.click();
    faces.at(-3)?.click();
  });

async function expectWhole(page: Page, path: string) {
  await page.goto(path);
  await page.locator("[data-live-board] [data-tile]").first().waitFor();
  await page.evaluate(() => document.fonts.ready);
  await closeMicScreen(page);
  await expect.poll(() => cutWords(page, "[data-live-board]"), { message: `${path}, nobody open` }).toEqual([]);
  await openTwo(page);
  await expect.poll(() => cutWords(page, "[data-live-board]"), { message: `${path}, two open` }).toEqual([]);
}

test.use({ viewport: { width: 1280, height: 800 } });

for (const sport of ["basketball", "baseball", "football", "volleyball", "ice_hockey"])
  test(`the built-in ${sport} board cuts no word off`, async ({ page }) => {
    test.setTimeout(60_000);
    for (const view of ["boxes", "rows"]) await expectWhole(page, `/dev/styleguide/prep-board?sport=${sport}&view=${view}&names=long`);
  });

test("a sport with no board of its own cuts no word off", async ({ page }) => {
  await expectWhole(page, "/dev/styleguide/prep-board?sport=basketball&rows=1&names=long");
});

test("a board uploaded in the older format cuts no word off", async ({ page }) => {
  await expectWhole(page, "/dev/styleguide/sheet-board");
});

for (const [sport, types] of Object.entries({
  football: ["fb1", "fb2", "fb3", "fb4", "fb5"],
  basketball: ["bb0", "bb1", "bb2", "bb3", "bb4", "bb5", "bb6"],
  "baseball and hockey": ["bs1", "bs2", "bs3", "hk1", "hk2", "hk3"],
  volleyball: ["vb1", "vb2", "vb3"],
}))
  test(`the uploaded ${sport} boards cut no word off`, async ({ page }) => {
    test.setTimeout(120_000);
    for (const type of types) await expectWhole(page, `/dev/styleguide/upload-board?type=${type}&names=long`);
  });

// Jed, Dec 30: "look how things get cut off with leaders. This happens with other things. That can't happen." A table in a
// thin column was wider than its box, so the second team's names went off its side.
for (const [type, add, names = "longest"] of [
  ["bb0", "leaders"],
  // With everyday names the table was only 1px too wide.
  ["bb0", "leaders,quarters", "usual"],
  ["bb2", "leaders,quarters"],
  ["fb1", "leaders,quarters"],
  ["bs2", "leaders,quarters"],
  ["vb3", "leaders,results"],
])
  test(`tables in a thin column of the ${type} board are whole, with a gap between the teams (${names} names)`, async ({ page }) => {
    test.setTimeout(60_000);
    await page.goto(`/dev/styleguide/upload-board?type=${type}&names=${names}&add=${add}&wide=0.4`);
    await drawn(page);
    await page.evaluate(() => document.fonts.ready);
    await closeMicScreen(page);
    const boxes = page.locator("[data-yours] :is([data-is=info], [data-is=matchup]):visible");
    await expect(boxes.filter({ hasText: "Leaders" })).toHaveCount(1);
    for (let i = 0; i < (await boxes.count()); i++) {
      const box = boxes.nth(i);
      const all = box.getByRole("button", { name: /^All of/ });
      // Down to its heading, or cut short: All shows the rest of it. The board puts it back whenever it's arranged again.
      const show = async (open: boolean) => {
        if ((await all.isVisible()) && (await box.getAttribute("data-all-open")) !== (open ? "" : null)) await all.click();
      };
      await expect(async () => {
        await show(true);
        const found = [await cutWords(page, "[data-live-board]"), await box.evaluate(crowdedCells), await box.evaluate(pastEdge)];
        expect(!(await all.isVisible()) || (await box.getAttribute("data-all-open")) === "", `box ${i + 1} is open`).toBe(true);
        expect(found, `box ${i + 1}`).toEqual([[], [], []]);
      }).toPass({ timeout: 8_000 });
      await show(false);
    }
  });

/** Tables wider than the room in their box, by even a pixel or two: the edge of the last number goes first. */
const pastEdge = (box: Element): string[] =>
  [...box.querySelectorAll("table")].flatMap((table) => {
    const by = table.getBoundingClientRect().right - table.parentElement!.getBoundingClientRect().right;
    return by > 0.5 ? [`${table.className || "table"} by ${by.toFixed(1)}px`] : [];
  });

/** Cells whose words run into the next cell's, or whose number is broken over two lines. */
function crowdedCells(box: Element): string[] {
  const words = (cell: Element) => {
    const range = document.createRange();
    range.selectNodeContents(cell);
    return [...range.getClientRects()].filter((r) => r.width > 1);
  };
  return [...box.querySelectorAll("tr")].flatMap((row) => {
    const cells = [...row.children].filter((cell) => cell.textContent?.trim()).map((cell) => ({ cell, rects: words(cell) }));
    return cells.flatMap(({ cell, rects }, i) => {
      const next = cells[i + 1]?.rects ?? [];
      const meets = rects.some((a) => next.some((b) => Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 6 && b.left - a.right < 3));
      const split = /^[\d.,%-]+$/.test(cell.textContent!.trim()) && new Set(rects.map((r) => Math.round(r.top))).size > 1;
      return meets || split ? [cell.textContent!.trim()] : [];
    });
  });
}

test("a long last name in wide letters goes narrow before it breaks", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/dev/styleguide/upload-board?type=fb1&names=long");
  await drawn(page);
  const lines = page.locator(".yb-tile[data-mode=rest] .yb-last:visible", { hasText: "Wojciechowski" }).first();
  await expect
    .poll(() =>
      lines.evaluate((name) => {
        const range = document.createRange();
        range.selectNodeContents(name);
        return new Set([...range.getClientRects()].map((r) => Math.round(r.top))).size;
      }),
    )
    .toBe(1);
});

test("a board that sets the whole name in one style keeps it in one, however long the last name", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  for (const type of ["fb2", "bb0", "bs2", "hk2"]) {
    const layout = compose(ALL_PRESETS.find((design) => design.id === type)!.facts)!;
    const spec = { ...layout, look: { ...layout.look, first: "with", name: "wide" } };
    await page.goto(`/dev/styleguide/upload-board?names=long&spec=${encodeURIComponent(JSON.stringify(spec))}`);
    await drawn(page);
    const names = await page.locator(".yb-tile[data-mode=rest] .yb-name:has(.yb-given):visible").evaluateAll((all) =>
      all.map((name) => {
        const style = [".yb-given", ".yb-last"].map((part) => getComputedStyle(name.querySelector(part)!));
        return {
          name: name.textContent,
          long: name.closest("[data-long]")?.getAttribute("data-long"),
          same: style[0].fontFamily === style[1].fontFamily && style[0].fontSize === style[1].fontSize,
        };
      }),
    );
    expect(names.filter(({ long }) => long === "very" || long === "more").length).toBeGreaterThan(0);
    expect(
      names.filter(({ same }) => !same),
      type,
    ).toEqual([]);
  }
});

// Jed, Dec 30: "The Next: in the name bar should show next two games", and "shouldn't be a box".
test("each name bar has the next two games, whole, and opens the schedule", async ({ page }) => {
  for (const type of ["bb0", "bb1", "bb3"]) {
    await page.goto(`/dev/styleguide/upload-board?type=${type}&names=longest`);
    await drawn(page);
    await closeMicScreen(page);
    const bars = page.locator("[data-yours] [data-is=team]:visible");
    await expect(bars).toHaveCount(2);
    for (const bar of await bars.all()) await expect(bar.getByRole("button")).toHaveText(/^Next: .+ \d+\/\d+, then .+ \d+\/\d+$/);
    await expect(page.locator("[data-yours]").getByText(/Next (two )?games?|After that/)).toHaveCount(0);
    await expect.poll(() => cutWords(page, "[data-live-board]"), { message: type }).toEqual([]);
    await bars.first().getByRole("button").click();
    await expect(page.locator(".pb-schedule:visible, [data-full-schedule]:visible").first()).toBeVisible();
    await page.keyboard.press("Escape");
  }
});

test("a heading that wraps once the uploaded board is drawn smaller still shows every line", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.goto("/dev/styleguide/upload-board?type=fb1&names=long");
  await page.locator("[data-live-board] [data-tile]").first().waitFor();
  await page.evaluate(() => document.fonts.ready);
  await closeMicScreen(page);
  await openTwo(page);
  await expect(page.locator("[data-layer]").first()).toHaveAttribute("style", /zoom/);
  const missing = () => page.locator(".yb-team:visible").evaluateAll((bars) => bars.map((bar) => Math.max(0, bar.scrollHeight - bar.clientHeight - 1)));
  expect(await missing()).toEqual([0, 0]);
  // Safari's letters don't shrink quite as much as the boxes do. Wider letters after everything was measured are the same thing.
  await page.addStyleTag({ content: ".yb-team h2 { letter-spacing: 4px }" });
  expect(Math.max(...(await missing()))).toBeGreaterThan(5);
  await page.setViewportSize({ width: 1280, height: 716 });
  await expect.poll(missing).toEqual([0, 0]);
});
