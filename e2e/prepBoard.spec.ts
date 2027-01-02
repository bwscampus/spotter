import { expect, test, type Page } from "@playwright/test";
import pg from "pg";
import data from "../lib/practice/basketball.json";
import { seedPractice } from "../scripts/seedPractice.mjs";
import { NO_DATABASE, cutWords, hasDatabase, signIn, testEmail } from "./helpers";

// The prep board (Jed, Dec 22) in a real browser: both views fit a laptop for
// every sport however many are open (Jed, Dec 23: no scrolling), football's two
// tabs switch, open players and the order survive a view switch, and a drag moves
// people cleanly, is saved, and comes back in both views and on paper.
// The rules without a browser are test/prepBoard.test.ts. Every name is made up.

const SPORTS = ["basketball", "baseball", "football", "volleyball", "ice_hockey"];
const DEMO = "/dev/styleguide/prep-board";

async function openDemo(page: Page, query: string) {
  await page.goto(`${DEMO}?${query}`);
  await expect(page.locator(".pb [data-tile]").first()).toBeVisible();
  // The board has fitted itself, so the page's code is running; the taps and keys are listened to a moment later.
  await expect(page.locator("[data-prep-grid]").first()).toHaveAttribute("style", /--band/);
  await page.evaluate(async () => {
    await document.fonts.ready;
    for (let i = 0; i < 3; i++) await new Promise((done) => requestAnimationFrame(() => setTimeout(done)));
  });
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

/** What doesn't fit: a panel with more in it than it shows, a player past its edge, a name cut short, a panel drawn smaller. */
const misfits = (page: Page) =>
  page.evaluate(() => {
    const seen = (el: Element) => el.getClientRects().length > 0;
    const words = (el: Element) => {
      const range = document.createRange();
      range.selectNodeContents(el);
      return range.getBoundingClientRect();
    };
    const out: string[] = [];
    for (const el of document.querySelectorAll(".pb-panel, .pb-rail"))
      if (el.scrollHeight > el.clientHeight + 1) out.push(`${el.className} over by ${el.scrollHeight - el.clientHeight}`);
    for (const panel of document.querySelectorAll(".pb-panel")) {
      const edge = panel.getBoundingClientRect().bottom + 1;
      for (const tile of panel.querySelectorAll<HTMLElement>("[data-tile]")) {
        if (!seen(tile)) {
          if (!tile.hasAttribute("data-off")) out.push(`${tile.dataset.key} is missing`);
          continue;
        }
        if (tile.getBoundingClientRect().bottom > edge) out.push(`${tile.dataset.key} is past the edge`);
        const face = [...tile.querySelectorAll("[data-face]")].find(seen)!.getBoundingClientRect();
        for (const line of tile.querySelectorAll(".pb-last, .pb-stats, .pb-row > b, .pb-recent, .pb-chip, td, .pb-notes p"))
          if (seen(line) && line.getBoundingClientRect().bottom > face.bottom + 1.5) out.push(`${tile.dataset.key}: ${line.textContent} is cut`);
        // An open player's one line or full table, side to side.
        for (const part of tile.querySelectorAll(".pb-open :is(h4, em, td, .pb-partner, button)"))
          if (seen(part) && part.getBoundingClientRect().right > face.right - 2) out.push(`${tile.dataset.key}: ${part.textContent} is off the side`);
        const [tag, table] = [tile.querySelector(".pb-partner"), tile.querySelector(".pb-tables")];
        if (tile.hasAttribute("data-older") && tag && table && seen(tag)) {
          // On a line of its own under the season (Jed, Dec 30), so touching it means both across and down.
          const [name, season] = [tag.getBoundingClientRect(), table.getBoundingClientRect()];
          if (name.right > season.left && name.top < season.bottom - 1 && name.bottom > season.top + 1)
            out.push(`${tile.dataset.key}: the partner's name runs into the season`);
        }
      }
      const { zoom } = panel.querySelector<HTMLElement>(".pb-grid")!.style;
      if (zoom) out.push(`drawn at ${zoom}`);
    }
    // In Rows, a name or how to say it running into the numbers, or recent form cut short.
    for (const el of document.querySelectorAll(".pb-row .pb-who, .pb-row .pb-recent")) {
      const inside = [...el.querySelectorAll("em")].filter(seen).some((em) => em.getBoundingClientRect().right > el.getBoundingClientRect().right + 1);
      if (seen(el) && (inside || (el.matches(".pb-recent") && el.scrollWidth > el.clientWidth + 1))) out.push(`${el.textContent} doesn't fit its column`);
    }
    // Nor one column's numbers, or a band's names for them, into the next.
    for (const line of document.querySelectorAll(".pb-line")) {
      if (!seen(line)) continue;
      const cells = [...line.children].slice(1).filter((el) => seen(el) && el.textContent);
      const right = cells.map((el) =>
        el.matches(".pb-who")
          ? Math.max(...[...el.querySelectorAll(".pb-last, em")].filter(seen).map((part) => part.getBoundingClientRect().right))
          : words(el).right,
      );
      cells.forEach((el, i) => {
        if (i && words(el).left < right[i - 1] + 1.5) out.push(`${cells[i - 1].textContent} runs into ${el.textContent}`);
      });
    }
    for (const el of document.querySelectorAll(".pb-last")) if (seen(el) && el.scrollWidth > el.clientWidth + 1) out.push(`${el.textContent} is cut`);
    if (document.documentElement.scrollHeight > innerHeight) out.push("the page scrolls");
    return out;
  });
/** Opens these many of the away team's players who rest on the board, spread through it. */
const openSome = (page: Page, count: number) =>
  page.evaluate((n) => {
    const tiles = [...document.querySelectorAll<HTMLElement>(".pb-team[data-side=away] [data-tile]:not([data-off])")];
    for (let i = 0; i < n; i++) tiles[Math.min(i * 4, tiles.length - 1)].querySelector<HTMLElement>("[data-face=rest]")!.click();
  }, count);

for (const sport of SPORTS)
  test(`${sport}: nothing scrolls or is cut with up to 3 open on one team, at any laptop size`, async ({ page }) => {
    test.setTimeout(90_000);
    for (const view of ["boxes", "rows"]) {
      await openDemo(page, `sport=${sport}&view=${view}`);
      for (const tab of sport === "football" ? ["Lincoln Lions ball", "Valley Vikings ball"] : [null]) {
        if (tab) await page.getByRole("button", { name: tab }).click();
        for (const open of [0, 1, 3]) {
          await openSome(page, open);
          await expect(page.locator("[data-tile][data-open]")).toHaveCount(open);
          // As if a booth partner had opened them, which adds their name.
          await page.evaluate(() => {
            for (const tile of document.querySelectorAll("[data-tile][data-open]")) {
              tile.setAttribute("data-from", "partner");
              for (const tag of tile.querySelectorAll("[data-partner-tag]")) tag.textContent = "Opened by Samantha";
            }
          });
          // One team's newest is the only full-size one.
          await expect(page.locator("[data-tile][data-older]")).toHaveCount(Math.max(0, open - 1));
          // The last is a 1440x900 screen less Chrome's own bars.
          for (const [width, height] of [
            [1440, 900],
            [1280, 800],
            [1440, 789],
          ]) {
            await page.setViewportSize({ width, height });
            await expect.poll(() => misfits(page), { message: `${sport} ${view} ${tab ?? ""} ${open} open at ${width}x${height}` }).toEqual([]);
          }
          for (let i = 0; i < open; i++) await page.keyboard.press("Escape");
          await expect(page.locator("[data-tile][data-open]")).toHaveCount(0);
        }
      }
    }
  });

test("a 60-player football roster fits too, everyone on it, backups down to a number and a name", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 789 });
  for (const view of ["boxes", "rows"]) {
    await openDemo(page, `sport=football&view=${view}&size=60`);
    await expect.poll(() => misfits(page)).toEqual([]);
    await openSome(page, 1);
    await expect.poll(() => misfits(page)).toEqual([]);
    expect(await page.locator("[data-tile][data-small]").count()).toBeGreaterThan(0);
  }
});

test("calling a shrunk player opens them at full size, with nobody at the bottom pushed off", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  for (const view of ["boxes", "rows"]) {
    await openDemo(page, `sport=basketball&view=${view}&size=30`);
    await openSome(page, 3);
    // One with a storyline and stats, the parts a shrunk player hides.
    const called = await page.evaluate(() => {
      const small = [...document.querySelectorAll<HTMLElement>(".pb-team[data-side=away] [data-tile][data-small]")];
      const tile = small.find((el) => el.querySelector(".pb-story"))!;
      tile.querySelector<HTMLElement>("[data-face=rest]")!.click();
      return tile.dataset.key!;
    });
    await expect(page.locator(`[data-key="${called}"][data-open]:not([data-small])`)).toHaveCount(1);
    expect(await misfits(page), view).toEqual([]);
  }
});

test("in a panel drawn smaller to fit, a dragged player stays under the pointer and lands where dropped", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 640 });
  await openDemo(page, "sport=ice_hockey&view=boxes&size=60");
  await openSome(page, 3);
  const zoom = await page.evaluate(() => parseFloat(document.querySelector<HTMLElement>(".pb-team[data-side=away] .pb-grid")!.style.zoom));
  expect(zoom).toBeLessThan(0.97);
  const [from, to] = await page.evaluate(() => {
    const tiles = [...document.querySelectorAll<HTMLElement>(".pb-team[data-side=away] [data-tile]:not([data-off], [data-open])")];
    return [tiles.at(-1)!.dataset.key!, tiles.at(-12)!.dataset.key!];
  });
  const target = (await page.locator(`[data-key="${to}"]`).boundingBox())!;
  await drag(page, from, to, true);
  const held = (await page.locator("[data-lifted]").boundingBox())!;
  const pointer = { x: target.x + target.width / 2, y: target.y + Math.min(40, target.height / 2) };
  expect(pointer.x).toBeGreaterThan(held.x - 1);
  expect(pointer.x).toBeLessThan(held.x + held.width + 1);
  expect(pointer.y).toBeGreaterThan(held.y - 1);
  expect(pointer.y).toBeLessThan(held.y + held.height + 1);
  await page.mouse.up();
  const after = await kept(page);
  expect(Math.abs(after.indexOf(from) - after.indexOf(to))).toBe(1);
});

test("in a window far too short for them, the storylines are drawn smaller, never scrolled or cut", async ({ page }) => {
  await page.setViewportSize({ width: 1000, height: 420 });
  await openDemo(page, "sport=basketball&view=boxes&long=1");
  const rail = () =>
    page.evaluate(() => {
      const each = [...document.querySelectorAll(".pb-rail")].map((el) => ({
        over: el.scrollHeight - el.clientHeight,
        past: [...el.querySelectorAll("[data-story]")].at(-1)!.getBoundingClientRect().bottom - el.getBoundingClientRect().bottom,
      }));
      return {
        over: Math.max(...each.map((el) => el.over)),
        past: Math.max(...each.map((el) => el.past)),
        scroll: getComputedStyle(document.querySelector(".pb-rail")!).overflowY,
      };
    });
  await expect.poll(async () => (await rail()).past).toBeLessThanOrEqual(1);
  expect((await rail()).over).toBeLessThanOrEqual(1);
  expect((await rail()).scroll).toBe("hidden");
});

test("the storyline boards fit themselves again when their words or a team's header grow after they're drawn (Jed, Dec 30)", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await openDemo(page, "sport=baseball&view=boxes&names=long");
  // What a font arriving late does on a slow laptop.
  await page.addStyleTag({ content: ".pb-told li { line-height: 1.34 !important } .pb-team > header { padding-block: 14px !important }" });
  const over = () => page.evaluate(() => Math.max(...[...document.querySelectorAll(".pb-told")].map((el) => el.scrollHeight - el.clientHeight)));
  await expect.poll(over).toBeLessThanOrEqual(1);
  await expect.poll(() => cutWords(page, "[data-live-board]")).toEqual([]);
});

for (const [stories, sizes] of [
  // The most a team can have, then about what a team has by itself, in what a Chrome window leaves of a small laptop's screen.
  [12, [[1280, 800], [1440, 770], [1440, 900]]], // prettier-ignore
  [4, [[1280, 680], [1366, 650], [1280, 800]]], // prettier-ignore
] as const)
  test(`each team's score by quarter stays on its board with ${stories} storylines a team: they make the room (Jed, Jan 2)`, async ({ page }) => {
    for (const sport of ["basketball", "football"]) {
      await page.setViewportSize({ width: 1600, height: 1000 });
      await openDemo(page, `sport=${sport}&view=boxes`);
      await page
        .locator(".pb-told [data-stories]")
        .evaluateAll((lists, keep) => lists.forEach((list) => [...list.children].slice(keep).forEach((el) => el.remove())), stories);
      const scores = page.locator(".pb-told .pb-own-quarters");
      await expect(scores).toHaveCount(2);
      for (const [width, height] of sizes) {
        const message = `${sport} ${width}x${height}`;
        await page.setViewportSize({ width, height });
        for (const score of await scores.all()) await expect(score, message).toBeVisible();
        for (const side of ["away", "home"]) await expect.poll(() => cutWords(page, `.pb-told[data-side=${side}]`), { message }).toEqual([]);
        const type = await page.locator(".pb-told [data-story]").evaluateAll((els) => els.map((el) => parseFloat(getComputedStyle(el).fontSize)));
        expect(Math.min(...type), message).toBeGreaterThanOrEqual(13);
        expect(Math.max(...type), message).toBeLessThanOrEqual(14);
      }
      // A shorter window never has bigger storylines than a taller one.
      const byHeight: number[] = [];
      for (let height = 1000; height >= 650; height -= 25) {
        await page.setViewportSize({ width: 1280, height });
        await page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(() => requestAnimationFrame(done)))));
        byHeight.push(
          await page
            .locator(".pb-told [data-story]")
            .first()
            .evaluate((el) => parseFloat(getComputedStyle(el).fontSize)),
        );
      }
      expect(byHeight, sport).toEqual([...byHeight].sort((a, b) => b - a));
    }
  });

test("the longest storylines all fit, 12 a team, and none is left out", async ({ page }) => {
  for (const [width, height] of [
    [1440, 900],
    [1280, 800],
    [1366, 650],
  ]) {
    await page.setViewportSize({ width, height });
    await openDemo(page, "sport=basketball&view=boxes&long=1");
    await expect(page.locator(".pb-rail [data-story]")).toHaveCount(24);
    await expect.poll(() => misfits(page), { message: `${width}x${height}` }).toEqual([]);
    const past = () =>
      page.evaluate(() => {
        const past = (el: Element) => el.getBoundingClientRect().bottom > el.closest(".pb-rail")!.getBoundingClientRect().bottom + 1;
        return [...document.querySelectorAll(".pb-rail [data-story]")].filter(past).length;
      });
    expect(await past()).toBe(0);
    // A long story open over a wide stat table still leaves teammates their numbers, but for five on the smaller laptop
    // (three until the games along the bottom took their room: Jed, Dec 30).
    if (height < 700) continue;
    await openSome(page, 1);
    await expect.poll(() => misfits(page)).toEqual([]);
    expect(await page.locator(".pb-team[data-side=away] [data-tile][data-small]").count()).toBeLessThanOrEqual(width < 1400 ? 5 : 0);
  }
});

test("football's tabs: a click or the Tab key switches, and a name from the other tab opens on this one", async ({ page }) => {
  await openDemo(page, "sport=football&view=boxes");
  const bands = (side: string) => page.locator(`.pb-team[data-side=${side}] .pb-band:not([data-off])`).allTextContents();
  const [lincoln, valley] = [page.getByRole("button", { name: "Lincoln Lions ball" }), page.getByRole("button", { name: "Valley Vikings ball" })];
  await expect(lincoln).toHaveAttribute("aria-pressed", "true");
  expect(await bands("away")).toContain("Quarterback");
  expect(await bands("home")).toEqual(["Front seven", "Secondary"]);

  // A defender while the offense is up: on this tab, and gone again when closed.
  await page.evaluate(() => document.querySelector<HTMLElement>('[data-player="l-94"] [data-face=rest]')!.click());
  await expect(page.locator('[data-player="l-94"]')).toBeVisible();
  await expect(lincoln).toHaveAttribute("aria-pressed", "true");
  await page.keyboard.press("Escape");
  await expect(page.locator('[data-player="l-94"]')).toBeHidden();

  // The quarterback closes with the switch; the defender who rests on the new tab stays open.
  await page.evaluate(() => {
    for (const id of ["l-9", "l-94"]) document.querySelector<HTMLElement>(`[data-player="${id}"] [data-face=rest]`)!.click();
  });
  await page.keyboard.press("Tab");
  await expect(valley).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator("[data-tile][data-open]")).toHaveCount(1);
  await expect(page.locator('[data-player="l-94"]')).toHaveAttribute("data-open", "");
  expect(await bands("away")).toEqual(["Front seven", "Secondary"]);
  expect(await bands("home")).toContain("Quarterback");
  await lincoln.click();
  expect(await bands("away")).toContain("Quarterback");

  // A receiver who's a cornerback too stays open, on his defensive place, and in his turn.
  await page.evaluate(() => {
    for (const id of ["l-22", "v-7"]) document.querySelector<HTMLElement>(`[data-player="${id}"]:not([data-off]) [data-face=rest]`)?.click();
  });
  await expect(page.locator('[data-player="l-22"][data-open]')).toHaveCount(1);
  await page.keyboard.press("Tab");
  await expect(page.locator('[data-player="l-22"][data-open]:not([data-off])')).toHaveCount(1);
  await expect(page.locator('[data-player="l-22"][data-open]')).toHaveCount(1);
  await page.keyboard.press("Escape");
  await expect(page.locator("[data-tile][data-open]")).toHaveCount(0);
  await lincoln.click();

  // Tab belongs to a pop-up while one is up, like the partner's when the host ends the game.
  await page.evaluate(() => document.body.insertAdjacentHTML("beforeend", '<div role="alertdialog" id="notice"><button>Continue</button></div>'));
  await page.keyboard.press("Tab");
  await expect(lincoln).toHaveAttribute("aria-pressed", "true");
  await page.evaluate(() => document.querySelector("#notice")!.remove());

  // The tab stays through a view switch, and other sports have no tabs.
  await valley.click();
  await page.getByRole("button", { name: "Rows", exact: true }).click();
  await expect(valley).toHaveAttribute("aria-pressed", "true");
  await openDemo(page, "sport=basketball&view=boxes");
  await expect(page.getByRole("button", { name: / ball$/ })).toHaveCount(0);
});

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
          small: [...document.querySelectorAll(".pb *, .pb-rail *")].filter(
            (el) => text(el) && el.getClientRects().length && parseFloat(getComputedStyle(el).fontSize) < 13,
          ).length,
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
      expect(seen, `${sport} ${view}`).toMatchObject({ small: 0, cut: [], rounded: 0, fields: 0, stories: 24 });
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

test("a board uploaded before keeps its boxes, everyone on it with a whole surname, between the two storyline boards", async ({ page }) => {
  const look = { columns: 4, order: "position", notes: "small", lines: "thin", corners: "square", type: "condensed", density: "tight" };
  for (const board of [
    { ...look, sport: "basketball", stats: ["PPG", "RPG", "APG"], units: false },
    // 40 players a team, in three groups: short boxes.
    { ...look, sport: "football", stats: ["YDS", "TD"], units: true },
  ])
    for (const [width, height] of [
      [1440, 900],
      [1280, 800],
    ]) {
      await page.setViewportSize({ width, height });
      await page.goto(`/dev/styleguide/upload-board?spec=${encodeURIComponent(JSON.stringify(board))}`);
      await expect(page.getByRole("complementary", { name: /storylines$/ })).toHaveCount(2);
      await page.evaluate(() => document.fonts.ready);
      const names = await page.locator("[data-tile] [data-face=rest] .uppercase").evaluateAll((els) =>
        els.map((el) => {
          const [name, box] = [el, el.closest("[data-face=rest]")!].map((e) => e.getBoundingClientRect());
          return { name: el.textContent, cut: el.scrollWidth > el.clientWidth + 1 || name.bottom > box.bottom + 1 || box.bottom > innerHeight };
        }),
      );
      expect(names.length).toBeGreaterThan(20);
      expect(
        names.filter(({ cut }) => cut),
        `${board.sport} at ${width}x${height}`,
      ).toEqual([]);
    }
});

test("backups say something: who they are at rest, a number or a position when shrunk, never half a word", async ({ page }) => {
  let shrunk = 0;
  for (const [width, height] of [
    [1440, 900],
    [1280, 800],
  ]) {
    await page.setViewportSize({ width, height });
    for (const open of ["", "&open=r2Sato,h22Brandt"]) {
      await page.goto(`/dev/styleguide/upload-board?sport=football${open}`);
      await expect(page.locator("[data-player] .pb-bio").first()).toBeAttached();
      await page.evaluate(() => document.fonts.ready);
      await page.waitForTimeout(400);
      const said = await page
        .locator(".pb-small span, .pb-box .pb-bio span")
        .evaluateAll((els) =>
          els
            .filter((el) => el.getClientRects().length && el.clientWidth > 0)
            .map((el) => ({ text: el.textContent, small: Boolean(el.closest(".pb-small")), cut: el.scrollWidth > el.clientWidth + 1 })),
        );
      // At rest every backup has a box. With players open, a big screen may have room to shrink nobody.
      if (open) shrunk += said.filter(({ small }) => small).length;
      else expect(said.filter(({ small }) => !small).length, `${width}`).toBeGreaterThan(0);
      expect(
        said.filter(({ cut }) => cut),
        `${width} ${open}`,
      ).toEqual([]);
    }
  }
  expect(shrunk).toBeGreaterThan(0);
});

// A team with only a roster: each box says what they play, their grade and size, in type that grows with the box.
test("a box with no numbers keeps its lines apart on every screen, and loses none to a bigger one", async ({ page }) => {
  await openDemo(page, "sport=basketball&data=none");
  const lines = () =>
    page.locator("[data-tile] .pb-box .pb-bio:visible").evaluateAll((bios) =>
      bios.map((bio) => {
        const edge = bio.getBoundingClientRect();
        const rows = [...bio.children]
          .map((row) => ({ at: row.getBoundingClientRect(), size: parseFloat(getComputedStyle(row).fontSize) }))
          .filter(({ at }) => at.left < edge.right);
        return { shown: rows.length, tight: rows.slice(1).some(({ at, size }, i) => at.top - rows[i].at.top < size) };
      }),
    );
  let before = 0;
  for (const [width, height] of [
    [1280, 720],
    [1366, 768],
    [1440, 900],
    [1920, 1080],
  ]) {
    await page.setViewportSize({ width, height });
    const shown = async () => (await lines()).reduce((sum, bio) => sum + bio.shown, 0);
    await expect.poll(async () => (await lines()).filter((bio) => bio.tight).length, { message: `${width}x${height}` }).toBe(0);
    await expect.poll(shown).toBeGreaterThanOrEqual(Math.max(before, 6));
    before = await shown();
  }
  // Both lines of every one, with the room there is on a big screen.
  expect(before).toBe((await lines()).length * 2);
});
