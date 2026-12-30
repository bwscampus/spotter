import { expect, test, type Page } from "@playwright/test";
import { cutWords, fakeDeepgram } from "./helpers";

// Board quality control (Jed, Dec 30: "the boards are inconsistent"). Our own
// board, in every sport, both views, every laptop size and three amounts of
// saved info, must always be the same board: the same blocks in the same places
// for both teams, five last games and two next ones, nothing cut and nothing on
// top of anything else. Then the new controls in a real browser: flip, resize,
// a double click with Undo, and the full schedule. Every name is made up.

const SPORTS = ["basketball", "baseball", "football", "volleyball", "ice_hockey", "soccer"];
/** 1440x789 is a 1440x900 screen less Chrome's own bars; 1280x680 is the same on a small laptop. */
const SIZES = [
  [1280, 680],
  [1280, 800],
  [1440, 789],
  [1440, 900],
  [1920, 1080],
] as const;

const query = (sport: string, more = "") => (sport === "soccer" ? `rows=1${more}` : `sport=${sport}${more}`);

async function openDemo(page: Page, search: string) {
  await page.goto(`/dev/styleguide/prep-board?${search}`);
  await expect(page.locator("[data-live-board] [data-tile]").first()).toBeVisible();
  // The server's drawing is only a first guess at the sizes: wait until React has the page.
  await page.waitForFunction(() => {
    const board = document.querySelector("[data-live-board]");
    return board !== null && Object.keys(board).some((key) => key.startsWith("__reactProps"));
  });
  // Then until nothing has moved for a while: an uploaded board is arranged again once its fonts are in.
  await page.evaluate(async () => {
    await document.fonts.ready;
    const places = () =>
      [...document.querySelectorAll("[data-tile]")]
        .map((el) => {
          const r = el.getBoundingClientRect();
          return `${r.left},${r.top},${r.height}`;
        })
        .join();
    for (let last = "", same = 0, tries = 0; same < 4 && tries < 60; tries++) {
      await new Promise((done) => setTimeout(done, 50));
      const now = places();
      same = now === last ? same + 1 : 0;
      last = now;
    }
  });
}

/** Everything about one board that isn't as every board has to be. Empty when it's right. */
const problems = (page: Page, full: boolean) =>
  page.evaluate((everything) => {
    const out: string[] = [];
    const seen = (el: Element) => el.getClientRects().length > 0;
    const box = (el: Element) => el.getBoundingClientRect();
    const near = (a: number, b: number) => Math.abs(a - b) <= 1.5;
    const text = (el: Element) => (el.textContent ?? "").replace(/\s+/g, " ").trim();
    const both = (selector: string) => ["away", "home"].map((side) => document.querySelector<HTMLElement>(selector.replaceAll("SIDE", side)));

    // The same blocks, in the same order, at the same heights, on both sides.
    const [a, h] = both("aside[data-side=SIDE]");
    if (Boolean(a) !== Boolean(h)) out.push("only one team has a side column");
    if (everything && !a) out.push("no side columns");
    if (a && h) {
      const heads = (el: Element) =>
        [...el.querySelectorAll("h3")].filter(seen).map((x) => ({ words: text(x).replace(/\d+$/, ""), top: box(x).top, height: box(x).height }));
      const [left, right] = [heads(a), heads(h)];
      // The score by quarter is there when a file had it and there's room.
      if (!/^Team stats,Leaders,((Score|Goals) by [a-z]+,)?Storylines$/.test(left.map((x) => x.words).join()) && everything)
        out.push(`the side column has ${left.map((x) => x.words).join()}`);
      if (left.map((x) => x.words).join() !== right.map((x) => x.words).join()) out.push("the side columns have different blocks");
      left.forEach((x, i) => {
        if (right[i] && !(near(x.top, right[i].top) && near(x.height, right[i].height))) out.push(`${x.words} is at ${x.top} and ${right[i].top}`);
      });
      if (!near(box(a).width, box(h).width) || !near(box(a).height, box(h).height)) out.push("the side columns are different sizes");
      const labels = (el: Element) => [...el.querySelectorAll("dt")].map(text).join();
      if (labels(a) !== labels(h)) out.push(`different stats: ${labels(a)} / ${labels(h)}`);
      for (const side of [a, h]) {
        for (const el of side.querySelectorAll<HTMLElement>("h2, h3, dt, dd, dd *, li, .pb-leads > div, .pb-nums > div"))
          if (seen(el) && (box(el).right > box(side).right + 1 || box(el).bottom > box(side).bottom + 1)) out.push(`${text(el)} runs out of the side column`);
        for (const el of side.querySelectorAll<HTMLElement>("h2, h3, dt, dd"))
          if (el.scrollWidth > el.clientWidth + 1) out.push(`${text(el)} is cut in the side column`);
        for (const row of side.querySelectorAll(".pb-leads > div")) {
          const [dt, dd] = [row.querySelector("dt")!, row.querySelector("dd")!];
          const range = document.createRange();
          range.selectNodeContents(dt);
          const words = range.getBoundingClientRect().right;
          range.selectNodeContents(dd);
          if (text(dd) && range.getBoundingClientRect().left < words + 4) out.push(`${text(row)} runs together`);
        }
        if (everything && side.querySelectorAll("[data-stories] > li").length === 0) out.push("no storylines");
        // As it's really drawn: a board shrunk to fit still says 13px. A pixel under is the least it may be, in a 1280x680 window.
        const list = side.querySelector<HTMLElement>("[data-stories]");
        const type = list ? parseFloat(getComputedStyle(list.querySelector("li")!).fontSize) * (parseFloat(list.style.zoom) || 1) : 13;
        if (type < (innerHeight < 700 ? 12 : 13)) out.push(`the storylines are drawn at ${type.toFixed(1)}px`);
      }
    }

    // The players start at the same height, under names in one size and the same coach lines.
    const [pa, ph] = ["away", "home"].map(
      (side) => document.querySelector(`.pb-team[data-side=${side}]`) ?? document.querySelector(`[data-team=${side}]`)!.closest("section")!,
    );
    if (!near(box(pa).top, box(ph).top) || !near(box(pa).height, box(ph).height) || !near(box(pa).width, box(ph).width))
      out.push("the two teams are different sizes");
    const [ca, ch] = [pa, ph].map((el) => el.querySelector(".pb-coach"));
    if (Boolean(ca) !== Boolean(ch)) out.push("only one team has a coach line");
    if (everything && !ca) out.push("no coach line");
    if (ca && ch && !(near(box(ca).top, box(ch).top) && near(box(ca).height, box(ch).height))) out.push("the coach lines don't line up");
    if (everything) for (const el of [ca, ch]) if (el && !/^Coach \S+/.test(text(el))) out.push(`the coach line says ${text(el)}`);
    const firsts = [pa, ph].map((el) => Math.min(...[...el.querySelectorAll("[data-tile]")].filter(seen).map((tile) => box(tile).top)));
    if (!near(firsts[0], firsts[1])) out.push(`the players start at ${firsts.join(" and ")}`);
    for (const el of [pa, ph]) {
      const h2 = el.querySelector<HTMLElement>("h2")!;
      if (h2.scrollWidth > h2.clientWidth + 1) out.push(`${text(h2)} is cut`);
      for (const name of el.querySelectorAll<HTMLElement>("[data-face=rest] .truncate.uppercase, .pb-last"))
        if (seen(name) && name.scrollWidth > name.clientWidth + 1) out.push(`${text(name)} is cut`);
      // A row of the number board: every line of type is inside it.
      for (const row of el.querySelectorAll("li[data-tile] > [data-face=rest]"))
        for (const cell of row.children)
          if (seen(row) && !cell.children.length && parseFloat(getComputedStyle(cell).fontSize) > box(row).height)
            out.push(`${text(row)} is taller than its row`);
    }

    // Five last games and two next ones, for both teams, whole.
    const [ga, gh] = both(".pb-games[data-side=SIDE]");
    if (Boolean(ga) !== Boolean(gh)) out.push("only one team has its games");
    if (everything && !ga) out.push("no games");
    for (const games of [ga, gh]) {
      if (!games) continue;
      const lines = (selector: string) => [...games.querySelectorAll<HTMLElement>(`${selector} > li`)];
      const [last, next] = [lines("[data-last-five]"), lines("[data-next-two]")];
      const said = (list: HTMLElement[]) => list.some((li) => li.hasAttribute("data-none"));
      if (last.length !== 5 && !said(last)) out.push(`${last.length} last games and no word why`);
      if (everything && (last.length !== 5 || said(last))) out.push(`only ${last.length} of the last five`);
      if (everything && (next.length !== 2 || said(next))) out.push(`only ${next.length} of the next two`);
      if (everything && !games.querySelector("[data-schedule]")) out.push("no way to the full schedule");
      for (const li of [...last, ...next]) {
        const at = box(li);
        if (!seen(li) || at.top < box(games).top || at.bottom > box(games).bottom + 1 || at.right > box(games).right + 1)
          out.push(`${text(li)} isn't all there`);
        const opponent = li.querySelector<HTMLElement>("span");
        if (opponent && opponent.scrollWidth > opponent.clientWidth + 1) out.push(`${text(li)} is cut`);
        if (opponent && box(opponent).top >= at.bottom) out.push(`${text(li)} has lost its opponent`);
      }
    }
    if (ga && gh && !(near(box(ga).top, box(gh).top) && near(box(ga).width, box(gh).width))) out.push("the games don't line up");

    // Nothing on top of anything else, and nothing off the screen.
    const parts = [a, h, pa, ph, ga, gh, document.querySelector("[data-live-board] > header"), document.querySelector("[data-live-board] > footer")].filter(
      (el): el is HTMLElement => el !== null,
    );
    parts.forEach((one, i) => {
      const r = box(one);
      if (r.left < -1 || r.top < -1 || r.right > innerWidth + 1 || r.bottom > innerHeight + 1) out.push(`${one.className.split(" ")[0]} is off the screen`);
      for (const two of parts.slice(i + 1)) {
        const s = box(two);
        if (Math.min(r.right, s.right) - Math.max(r.left, s.left) > 1 && Math.min(r.bottom, s.bottom) - Math.max(r.top, s.top) > 1)
          out.push(`${one.getAttribute("aria-label")} is over ${two.getAttribute("aria-label")}`);
      }
    });
    if (document.documentElement.scrollHeight > innerHeight || document.documentElement.scrollWidth > innerWidth) out.push("the page scrolls");
    return [...new Set(out)];
  }, full);

for (const sport of SPORTS)
  test(`${sport}: the same board for both teams at every size, in both views, however much is saved`, async ({ page }) => {
    test.setTimeout(120_000);
    // "crowded": a 24-player roster, as soccer has.
    for (const data of ["full", "some", "none", "crowded"])
      for (const view of sport === "soccer" ? ["rows"] : ["boxes", "rows"]) {
        await openDemo(page, query(sport, `&view=${view}&${data === "crowded" ? "size=24" : `data=${data}`}`));
        for (const flipped of data === "full" ? [false, true] : [false]) {
          if (flipped) await page.getByRole("button", { name: "Flip teams" }).click();
          for (const [width, height] of SIZES) {
            await page.setViewportSize({ width, height });
            await expect
              .poll(() => problems(page, data === "full"), { message: `${sport} ${view} ${data}${flipped ? " flipped" : ""} at ${width}x${height}` })
              .toEqual([]);
          }
        }
      }
  });

test("long schools, opponents and names leave both teams' blocks level, and every opponent is there", async ({ page }) => {
  test.setTimeout(90_000);
  for (const sport of SPORTS)
    for (const view of sport === "soccer" ? ["rows"] : ["boxes", "rows"]) {
      await openDemo(page, query(sport, `&view=${view}&names=long`));
      for (const [width, height] of [SIZES[0], SIZES[3]]) {
        await page.setViewportSize({ width, height });
        await expect.poll(() => problems(page, false), { message: `${sport} ${view} at ${width}x${height}` }).toEqual([]);
      }
    }
  // Longer than any of those: on two lines, and not dropped with the date.
  await openDemo(page, "sport=basketball&names=longest");
  await expect.poll(() => problems(page, false)).toEqual([]);
  expect(await cutWords(page, ".pb-games-row")).toEqual([]);
  for (const side of ["away", "home"]) {
    await page.locator(`button[data-schedule=${side}]`).click();
    expect(await cutWords(page, `[data-schedule-panel=${side}]`)).toEqual([]);
    await page.keyboard.press("Escape");
  }
});

/** The two teams' places: which is on the left, in the players, the side columns and the games. */
const onLeft = (page: Page) =>
  page.evaluate(() =>
    [".pb-team", "aside", ".pb-games"].map((selector) => {
      const [first] = [...document.querySelectorAll<HTMLElement>(`${selector}[data-side]`)].sort(
        (a, b) => a.getBoundingClientRect().left - b.getBoundingClientRect().left,
      );
      return first.dataset.side;
    }),
  );

test("a full bench with three players open isn't drawn smaller, and the coach's line is back when they close", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 680 });
  for (const view of ["boxes", "rows"]) {
    await openDemo(page, `sport=basketball&view=${view}&size=18`);
    const team = page.locator(".pb-team[data-side=away]");
    const zoom = () => team.locator(".pb-grid").evaluate((el) => parseFloat(el.style.zoom) || 1);
    await team.locator("[data-tile]").evaluateAll((tiles) => {
      for (const i of [0, 4, 8]) tiles[i].querySelector<HTMLElement>("[data-face=rest]")!.click();
    });
    await expect(team.locator("[data-tile][data-open]")).toHaveCount(3);
    expect(await zoom(), view).toBe(1);
    for (let i = 0; i < 3; i++) await page.keyboard.press("Escape");
    await expect(team.locator(".pb-coach")).toBeVisible();
    expect(await zoom(), view).toBe(1);
  }
});

for (const [size, names] of [
  [0, ""],
  [24, "&names=long"],
  [36, ""],
] as const)
  test(`a sport on number rows: three open players each show their whole name and their numbers, ${size ? `${size} players` : "a normal roster"}${names ? ", long names" : ""}`, async ({
    page,
  }) => {
    test.setTimeout(60_000);
    await openDemo(page, `rows=1${size ? `&size=${size}` : ""}${names}`);
    const side = page
      .getByRole("region")
      .filter({ has: page.locator("[data-tile]") })
      .first();
    for (const at of [6, 3, 0]) await side.locator('[data-face="rest"]:visible').nth(at).click();
    for (const [width, height] of SIZES) {
      await page.setViewportSize({ width, height });
      await expect
        .poll(
          () =>
            page.evaluate(() => {
              const out: string[] = [];
              const open = [...document.querySelectorAll<HTMLElement>("[data-tile][data-open]")];
              if (open.length !== 3) out.push(`${open.length} open`);
              for (const tile of open) {
                const face = tile.querySelector<HTMLElement>('[data-face="open"]')!;
                const edge = face.getBoundingClientRect();
                const whole = (el: Element) => {
                  const range = document.createRange();
                  range.selectNodeContents(el);
                  // The letters, not the line's spare room above and below them.
                  return [...range.getClientRects()].every(
                    (r) => r.top >= edge.top - 1 && r.bottom - r.height * 0.15 <= edge.bottom && r.right <= edge.right + 1,
                  );
                };
                const last = face.querySelector(".uppercase");
                if (!last || !whole(last)) out.push(`${last?.textContent ?? "a name"} is cut`);
                // Who they are, on the line above: each piece whole, or not there at all.
                const line = face.querySelector("[data-first-line]")!;
                const below = line.getBoundingClientRect().bottom - 2;
                for (const piece of line.children)
                  if (piece.getBoundingClientRect().top < below && (!whole(piece) || piece.scrollWidth > piece.clientWidth + 1))
                    out.push(`${piece.textContent} is cut`);
                if (line.firstElementChild!.getBoundingClientRect().top > below) out.push("no first name");
                const stats = [...face.querySelectorAll("dl > *")].slice(0, 3);
                if (stats.length < 3 || !stats.every(whole)) out.push(`${last?.textContent}'s numbers are cut`);
              }
              return out;
            }),
          { message: `${width}x${height}` },
        )
        .toEqual([]);
    }
  });

test("number rows: a team with no stats saved has room for its first names, not empty columns", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  // "some": the team on the left has none.
  await openDemo(page, "rows=1&data=some&size=20");
  const names = await page
    .getByRole("region")
    .filter({ has: page.locator("[data-tile]") })
    .first()
    .locator("[data-tile] [data-face=rest]")
    .evaluateAll((rows) =>
      rows.map((row) => {
        const first = row.querySelector(".text-slate")!;
        const [a, b] = [first.getBoundingClientRect(), first.parentElement!.getBoundingClientRect()];
        return a.top < b.bottom - 2 ? "" : row.textContent;
      }),
    );
  expect(names).toHaveLength(20);
  expect(names.filter(Boolean)).toEqual([]);
});

test("Flip teams moves everything of both teams to the other side, keeps who is open, and flips back", async ({ page }) => {
  await openDemo(page, "sport=basketball&open=w-3");
  await expect(page.locator("[data-player=w-3][data-open]")).toHaveCount(1);
  expect(await onLeft(page)).toEqual(["away", "away", "away"]);
  const flip = page.getByRole("button", { name: "Flip teams" });
  await flip.click();
  expect(await onLeft(page)).toEqual(["home", "home", "home"]);
  await expect(page.locator("[data-player=w-3][data-open]")).toHaveCount(1);
  await flip.click();
  expect(await onLeft(page)).toEqual(["away", "away", "away"]);
});

test("the line between starters and bench drags up and down like a window's edge, by mouse and by keys", async ({ page }) => {
  await openDemo(page, "sport=basketball");
  const team = page.locator(".pb-team[data-side=away]");
  const grip = team.getByRole("separator").first();
  const heights = () =>
    team.evaluate((el) => {
      const tall = (key: string) => el.querySelector<HTMLElement>(`[data-player="${key}"]`)!.getBoundingClientRect().height;
      return { starter: tall("w-3"), bench: tall("w-1"), line: el.querySelector("[role=separator]")!.getBoundingClientRect().top };
    });
  const before = await heights();
  const at = (await grip.boundingBox())!;
  await page.mouse.move(at.x + at.width / 2, at.y + at.height / 2);
  await page.mouse.down();
  await page.mouse.move(at.x + at.width / 2, at.y + at.height / 2 + 60, { steps: 6 });
  await page.mouse.up();
  const after = await heights();
  // The line is where it was let go, the starters are taller and the bench is shorter, and nothing is cut.
  expect(Math.abs(after.line - before.line - 60)).toBeLessThan(6);
  expect(after.starter).toBeGreaterThan(before.starter + 20);
  expect(after.bench).toBeLessThan(before.bench - 20);
  expect((await problems(page, true)).filter((p) => !p.startsWith("the players start"))).toEqual([]);
  // The other team hasn't moved.
  expect(
    await page
      .locator(".pb-team[data-side=home] [role=separator]")
      .first()
      .evaluate((el) => el.getBoundingClientRect().top),
  ).toBeCloseTo(before.line, 0);
  // Side to side does nothing.
  await grip.press("ArrowUp");
  expect((await heights()).line).toBeLessThan(after.line);
  await grip.press("Enter");
  expect((await heights()).line).toBeCloseTo(before.line, 0);
});

test("a double click takes off a player or a storyline, Undo is there at once, and brings them back", async ({ page }) => {
  await openDemo(page, "sport=basketball");
  const bell = page.locator(".pb-team [data-player=w-3]");
  const undo = page.locator("[data-undo]");
  await bell.locator("[data-face=rest]").dblclick();
  await expect(bell).toHaveCount(0);
  await expect(undo).toContainText("3 Bell removed");
  await undo.getByRole("button", { name: "Undo" }).click();
  await expect(bell).toBeVisible();
  await expect(bell).not.toHaveAttribute("data-open");
  await expect(undo).toHaveCount(0);

  const stories = page.locator("aside[data-side=home] [data-story]");
  const [count, words] = [await stories.count(), await stories.nth(1).innerText()];
  await stories.nth(1).dblclick();
  await expect(stories).toHaveCount(count - 1);
  await expect(undo).toContainText("removed");
  await page.keyboard.press("ControlOrMeta+z");
  await expect(stories).toHaveCount(count);
  expect(await stories.nth(1).innerText()).toBe(words);
  // Back as it was: not checked off by the clicks that took it off.
  await expect(stories.nth(1)).not.toHaveAttribute("data-done");
});

test("one click still opens a player, and two slow ones open and close nobody off the board", async ({ page }) => {
  await openDemo(page, "sport=basketball");
  const bell = page.locator(".pb-team [data-player=w-3]");
  await bell.locator("[data-face=rest]").click();
  await expect(bell).toHaveAttribute("data-open");
  await page.waitForTimeout(600);
  await bell.locator("[data-close]").click();
  await expect(bell).not.toHaveAttribute("data-open");
  await expect(bell).toBeVisible();
  await expect(page.locator("[data-undo]")).toHaveCount(0);
});

test("taking off a fourth player leaves the three who were open as they were", async ({ page }) => {
  await openDemo(page, "sport=basketball");
  const open = page.locator(".pb-team [data-tile][data-open]");
  for (const id of ["w-3", "w-11", "c-2"]) {
    await page.locator(`.pb-team [data-player=${id}] [data-face=rest]`).click();
    await page.waitForTimeout(500);
  }
  const before = await open.evaluateAll((tiles) => tiles.map((tile) => tile.getAttribute("data-player")));
  expect(before).toHaveLength(3);
  const fourth = page.locator(".pb-team[data-side=home] [data-tile]:not([data-open])").first();
  const id = await fourth.getAttribute("data-player");
  await fourth.locator("[data-face=rest]").dblclick();
  await expect(page.locator(`.pb-team [data-player="${id}"]`)).toHaveCount(0);
  expect(await open.evaluateAll((tiles) => tiles.map((tile) => tile.getAttribute("data-player")))).toEqual(before);
});

test("a last name two players share opens the one still on the board, and saying a name takes a schedule off them", async ({ page }) => {
  const deepgram = await fakeDeepgram(page);
  await openDemo(page, "sport=basketball&names=1");
  await page.getByRole("button", { name: "Turn on mic" }).click();
  await expect.poll(deepgram.open).toBe(true);
  const [picked, other] = await page.locator(".pb-team[data-side=away] [data-tile]").evaluateAll((tiles) => {
    const named = tiles.map((tile) => ({ id: tile.getAttribute("data-player"), last: tile.querySelector(".pb-last")?.textContent }));
    const last = named.find((one) => named.some((two) => two.id !== one.id && two.last === one.last))!.last;
    return named.filter((one) => one.last === last);
  });
  const tile = (id: string | null) => page.locator(`.pb-team [data-player="${id}"]`);
  await tile(picked.id).locator("[data-face=rest]").dblclick();
  await expect(tile(picked.id)).toHaveCount(0);
  await page.getByRole("button", { name: "Dismiss" }).click();
  deepgram.say(`${picked.last} brings it up`);
  await expect(tile(other.id)).toHaveAttribute("data-open");
  await page.locator("button[data-schedule=away]").click();
  await expect(page.locator("[data-schedule-panel=away]")).toBeVisible();
  deepgram.say(`and ${picked.last} scores`);
  await expect(page.locator("[data-schedule-panel=away]")).toBeHidden();
  await expect(tile(other.id)).toHaveAttribute("data-open");
});

test("a storyline about the coach that's taken off goes from under the coach's name too", async ({ page }) => {
  await openDemo(page, "sport=basketball&names=1");
  const coach = page.locator(".pb-team[data-side=away] .pb-coach");
  await expect(coach).toContainText("2 wins from a 20-win season");
  await page.locator(".pb-told [data-story]", { hasText: "2 wins from a 20-win season" }).dblclick();
  await expect(coach).not.toContainText("2 wins from");
  await page.locator("[data-undo]").getByRole("button", { name: "Undo" }).click();
  await expect(coach).toContainText("2 wins from a 20-win season");
});

test("the arrow keys move a crowded line, and bring a section back from names", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 680 });
  await openDemo(page, "sport=basketball&size=24");
  const panel = page.locator(".pb-team[data-side=away]");
  const bench = panel.locator("[data-item=band]").last();
  const small = panel.locator("[data-tile][data-small]");
  // Crowded: some of the bench is down to names before anything is moved.
  await expect(small.first()).toBeVisible();
  await panel.locator("[data-grip]").last().focus();
  await page.keyboard.press("ArrowDown");
  await expect(bench).toHaveAttribute("data-weight", "0");
  const names = await small.count();
  await page.keyboard.press("ArrowUp");
  await expect(bench).not.toHaveAttribute("data-weight", "0");
  expect(await small.count()).not.toBe(names);
});

test("everyone taken off can be put back from the menu", async ({ page }) => {
  await openDemo(page, "sport=basketball");
  for (const id of ["w-3", "c-2"]) {
    await page.locator(`.pb-team [data-player=${id}] [data-face=rest]`).dblclick();
    await expect(page.locator(`.pb-team [data-player=${id}]`)).toHaveCount(0);
  }
  await page.getByRole("button", { name: "More" }).click();
  await page.getByText("Put back 2 removed").click();
  for (const id of ["w-3", "c-2"]) await expect(page.locator(`.pb-team [data-player=${id}]`)).toBeVisible();
});

test("Compare opens the matchup and the score by quarter, whole, and Esc or a click on a player closes it", async ({ page }) => {
  for (const [sport, words] of [
    ["football", ["Total yards", "Score by quarter", "Added up from player stats", "Scored first in 7 of 9"]],
    ["basketball", ["Points a game", "Score by quarter"]],
    ["ice_hockey", ["Goals by period"]],
  ] as const) {
    await page.setViewportSize({ width: 1280, height: 680 });
    await openDemo(page, `sport=${sport}`);
    const panel = page.locator("[data-schedule-panel=compare]");
    const button = page.getByRole("button", { name: "Compare the two teams" });
    await expect(panel).toBeHidden();
    await button.last().click();
    await expect(panel).toBeVisible();
    for (const said of words) await expect(panel).toContainText(said);
    const off = await panel.evaluate((el) => {
      const r = el.getBoundingClientRect();
      const cells = [...el.querySelectorAll<HTMLElement>("th, td")];
      return r.left < 0 || r.right > innerWidth || r.bottom > innerHeight || cells.some((cell) => cell.scrollWidth > cell.clientWidth + 1);
    });
    expect(off).toBe(false);
    await page.keyboard.press("Escape");
    await expect(panel).toBeHidden();
    await button.first().click();
    await page
      .locator("[data-tile]:not([data-off]) [data-face=rest]")
      .first()
      .evaluate((el) => (el as HTMLElement).click());
    await expect(panel).toBeHidden();
  }
});

test("each team's own score by quarter is on its side when there's room", async ({ page }) => {
  await page.setViewportSize({ width: 1920, height: 1080 });
  await openDemo(page, "sport=football");
  await expect(page.locator("aside[data-side=away] [data-block=quarters]")).toContainText("Scored82104");
  await expect(page.locator("aside[data-side=home] [data-block=quarters]")).toBeVisible();
  expect(await problems(page, true)).toEqual([]);
});

test("a click on the next two games opens that team's whole schedule, and a called player closes it", async ({ page }) => {
  for (const sport of SPORTS) {
    await openDemo(page, query(sport));
    for (const side of ["away", "home"]) {
      const next = page.locator(`button[data-schedule=${side}]`);
      const schedule = page.locator(`[data-schedule-panel=${side}]`);
      await expect(schedule).toBeHidden();
      await next.click();
      await expect(schedule).toBeVisible();
      await expect(next).toHaveAttribute("aria-expanded", "true");
      // Every game, whole, on the screen, with today's marked.
      const cut = await schedule.evaluate((el) => {
        const r = el.getBoundingClientRect();
        const lines = [...el.querySelectorAll<HTMLElement>("li")];
        return {
          games: lines.length,
          off: r.top < 0 || r.left < 0 || r.right > innerWidth,
          cut: lines.filter((li) => li.scrollWidth > li.clientWidth + 1 || li.getBoundingClientRect().bottom > r.bottom).length,
        };
      });
      expect(cut).toMatchObject({ off: false, cut: 0 });
      expect(cut.games).toBeGreaterThan(7);
      await expect(schedule.locator("[data-today]")).toHaveCount(1);
      await page.keyboard.press("Escape");
      await expect(schedule).toBeHidden();
    }
    await page.locator("button[data-schedule=away]").click();
    const tile = page.locator("[data-team=home]:not([data-off]) [data-face=rest]").first();
    await tile.evaluate((el) => (el as HTMLElement).click());
    await expect(page.locator("[data-schedule-panel=away]")).toBeHidden();
  }
});

test("an opened player's numbers are all there in a narrow box of an uploaded board, down to the last column", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  await openDemo(page, "sport=basketball&yours=0");
  const rests = page.locator("[data-tile] [data-face=rest]");
  for (let i = 0; i < (await rests.count()); i += 3) {
    await rests.evaluateAll((all, at) => all.slice(at, at + 3).forEach((el) => (el as HTMLElement).click()), i);
    // Each table ends inside its player's box.
    const past = await page.locator("[data-tile][data-open] .yb-tables table").evaluateAll((tables) =>
      tables.flatMap((table) => {
        const edge = table.closest("[data-face=open]")!.getBoundingClientRect().right;
        return [...table.querySelectorAll("th, td")]
          .filter((cell) => cell.getClientRects().length > 0 && cell.getBoundingClientRect().right > edge)
          .map((cell) => `${table.closest<HTMLElement>("[data-tile]")!.dataset.tile}: ${cell.textContent}`);
      }),
    );
    expect(past).toEqual([]);
    for (let n = 0; n < 3; n++) await page.keyboard.press("Escape");
  }
});

// The ways boards write a number and a name (Jed's first pass: "nothing cut"), on the layouts they broke: a number in a cell of its
// own over a table's rows, beside a narrow box's name, and a pronunciation beside a last name.
for (const search of [
  "sport=baseball&yours=1&size=40&look=cell,plain,none",
  "sport=baseball&yours=0&size=40&look=plain,condensed,none",
  "sport=baseball&yours=1&size=40&look=plain,condensed,with",
  "sport=basketball&yours=0&look=cell,plain,before",
  "sport=basketball&yours=0&look=box,plain,with",
  "sport=basketball&yours=3&look=cell,plain,with",
  "sport=basketball&yours=3&look=circle,wide,with",
  "sport=football&yours=1&look=circle,condensed,with",
  "sport=football&yours=1&look=circle,wide,with",
  "sport=ice_hockey&yours=1&look=block,wide,before",
])
  test(`an uploaded board shows every resting player's number, name and stats whole: ${search}`, async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 720 });
    await openDemo(page, search);
    expect(await sliced(page)).toEqual([]);
  });

// A box's stats go on to another line before the room under them is left blank.
for (const search of ["sport=football&yours=0", "sport=football&yours=1", "sport=basketball&yours=1", "sport=volleyball&yours=0", "sport=ice_hockey&yours=1"])
  test(`an uploaded board's boxes never leave out a stat there's room for: ${search}`, async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await openDemo(page, search);
    const left = await page.locator("[data-tile][data-mode=rest]").evaluateAll((tiles) =>
      tiles.flatMap((tile) => {
        const stats = tile.querySelector<HTMLElement>('.yb-face[data-shape="box"] :is(.yb-line, .yb-stats[data-form="strip"]:not([data-set]))');
        if (!stats) return [];
        const over = stats.getBoundingClientRect().bottom;
        const out = [...stats.querySelectorAll<HTMLElement>(".yb-run > span, :scope > span")].filter(
          (el) => !el.matches(".yb-run") && el.getBoundingClientRect().top >= over - 1,
        );
        const drawn = [...tile.querySelectorAll(".yb-rest *")].filter(
          (el) => el.getClientRects().length > 0 && !stats.contains(el) && el.children.length === 0,
        );
        const foot = Math.max(over, ...drawn.map((el) => el.getBoundingClientRect().bottom));
        const room = tile.getBoundingClientRect().bottom - foot;
        return out.length && room > 45 ? [`${tile.getAttribute("data-tile")}: ${out.map((el) => el.textContent).join(" ")} (${Math.round(room)}px blank)`] : [];
      }),
    );
    expect(left).toEqual([]);
  });

test("a spot in the batting order or rotation never reads as part of the jersey number", async ({ page }) => {
  test.setTimeout(90_000);
  // Beside a number with no badge around it, spot 4 and number 7 read as 47.
  for (const [width, height] of [
    [1280, 720],
    [1440, 900],
  ]) {
    await page.setViewportSize({ width, height });
    for (const search of [
      "sport=baseball&size=23&names=long",
      "sport=baseball&size=23&names=long&data=none",
      "sport=volleyball&names=long",
      "sport=volleyball",
    ]) {
      await openDemo(page, search);
      const { seen, close } = await page.locator(".pb-box .pb-ord").evaluateAll((spots) => {
        const ink = (el: Element) => {
          const range = document.createRange();
          range.selectNodeContents(el);
          return range.getBoundingClientRect();
        };
        const shown = spots.filter((spot) => spot.getClientRects().length);
        return {
          seen: shown.length,
          close: shown.flatMap((spot) => {
            const number = spot.parentElement!.querySelector(".pb-no")!;
            const [a, b] = [ink(spot), ink(number)];
            const badge = getComputedStyle(number).backgroundColor !== "rgba(0, 0, 0, 0)" || getComputedStyle(number).borderTopWidth !== "0px";
            return !badge && a.bottom > b.top && b.left - a.right < 5 ? [`${spot.textContent}|${number.textContent}`] : [];
          }),
        };
      });
      expect(seen, search).toBeGreaterThan(5);
      expect(close, `${search} at ${width}`).toEqual([]);
    }
  }
});

test("a backup in a formation's bar has their name beside the number, however long it is", async ({ page }) => {
  // Any lower, and two lines of next games in each name bar leave no room for a starter's box, so nobody is behind one.
  await page.setViewportSize({ width: 1280, height: 800 });
  await openDemo(page, "sport=football&yours=1&size=60&names=longest");
  const bars = page.locator("[data-tile][data-behind] .yb-chip");
  expect(await bars.count()).toBeGreaterThan(3);
  const alone = await bars.evaluateAll((chips) =>
    chips.flatMap((chip) => {
      // As narrow as a nine-across formation's.
      chip.closest<HTMLElement>("[data-tile]")!.style.width = "100px";
      const [bar, name] = [chip.getBoundingClientRect(), chip.querySelector(":scope > span")!];
      const at = name.getBoundingClientRect();
      return at.top >= bar.bottom - 2 || at.width < 30 ? [name.textContent] : [];
    }),
  );
  expect(alone).toEqual([]);
});

/** Every number, name, pronunciation, stat and row of team info that's cut through, broken in two, or drawn over another. */
const sliced = (page: Page) =>
  page.evaluate(() => {
    const out: string[] = [];
    const seen = (el: Element) => el.getClientRects().length > 0;
    const words = (el: Element) => {
      const range = document.createRange();
      range.selectNodeContents(el);
      return range;
    };
    // The letters themselves, without the space over and under them.
    const ink = (el: Element) => {
      const { left, right, top, bottom, height } = words(el).getBoundingClientRect();
      return { left, right, top: top + height * 0.2, bottom: bottom - height * 0.2 };
    };
    const edge = (el: Element) => {
      const clip = { left: 0, right: innerWidth, top: 0, bottom: innerHeight };
      for (let up: Element | null = el; up; up = up.parentElement) {
        if (getComputedStyle(up).overflow === "visible") continue;
        const r = up.getBoundingClientRect();
        clip.left = Math.max(clip.left, r.left);
        clip.right = Math.min(clip.right, r.right);
        clip.top = Math.max(clip.top, r.top);
        clip.bottom = Math.min(clip.bottom, r.bottom);
      }
      return clip;
    };
    for (const tile of document.querySelectorAll("[data-tile][data-mode=rest]")) {
      const parts = [...tile.querySelectorAll(".yb-rest :is(.yb-no > b, .yb-no > i, .yb-last, .yb-say, .yb-cell b, .yb-stats b, .yb-stats small)")]
        .filter((el) => seen(el) && el.textContent?.trim())
        .map((el) => ({ el, at: ink(el), clip: edge(el), says: `${tile.getAttribute("data-tile")} ${el.textContent}` }));
      const drawn = parts.filter(({ el, at, clip, says }) => {
        const gone = at.top >= clip.bottom - 1 || at.left >= clip.right - 1;
        if (gone && el.matches(".yb-no > b, .yb-last")) out.push(`${says}: not there`);
        if (gone) return false;
        if (at.bottom > clip.bottom + 1 || at.top < clip.top - 1 || at.right > clip.right + 2) out.push(`${says}: cut`);
        if (el.matches(".yb-last") && !/[- ]/.test(el.textContent!) && words(el).getClientRects().length > 1) out.push(`${says}: broken in two`);
        return true;
      });
      drawn.forEach((a, i) => {
        for (const b of drawn.slice(i + 1))
          if (Math.min(a.at.right, b.at.right) - Math.max(a.at.left, b.at.left) > 2 && Math.min(a.at.bottom, b.at.bottom) - Math.max(a.at.top, b.at.top) > 2)
            out.push(`${a.says} over ${b.says}`);
      });
    }
    for (const row of document.querySelectorAll('[data-yb][data-is="info"] :is(tr, dl > div, p)')) {
      if (!seen(row) || !row.textContent?.trim()) continue;
      const [at, clip] = [ink(row), edge(row)];
      if (at.top < clip.bottom - 1 && at.bottom > clip.bottom + 1) out.push(`${row.textContent}: half a row`);
    }
    return out;
  });

// A board copied from one the announcer uploaded has its own layout, so it isn't held to ours. The controls still work on it.
for (const [sport, design] of [
  ["basketball", 0],
  ["basketball", 1],
  ["football", 0],
  ["volleyball", 0],
  ["ice_hockey", 0],
] as const)
  test(`an uploaded ${sport} board (${design}) flips, takes a player off and puts them back, and opens the schedule`, async ({ page }) => {
    await openDemo(page, `sport=${sport}&yours=${design}`);
    // Every player drawn as a whole tile, by where they are: the first of each team.
    const spots = () =>
      page.evaluate(() =>
        ["away", "home"].map((side) => {
          const r = document.querySelector(`[data-tile][data-team=${side}]:not([data-off])`)!.getBoundingClientRect();
          return [Math.round(r.left), Math.round(r.top)];
        }),
      );
    const before = await spots();
    const flip = page.getByRole("button", { name: "Flip teams" });
    await flip.click();
    const flipped = await spots();
    expect(flipped).not.toEqual(before);
    // The team that was on the left, or on top, no longer is.
    const axis = Math.abs(before[0][0] - before[1][0]) > Math.abs(before[0][1] - before[1][1]) ? 0 : 1;
    expect(Math.sign(flipped[0][axis] - flipped[1][axis])).toBe(-Math.sign(before[0][axis] - before[1][axis]));
    await flip.click();
    expect(await spots()).toEqual(before);

    const tile = page.locator("[data-tile][data-team=home]:not([data-off])").first();
    const id = await tile.getAttribute("data-player");
    await tile.locator("[data-face=rest]").dblclick();
    await expect(page.locator(`[data-tile][data-player="${id}"]:not([data-off])`)).toHaveCount(0);
    await page.locator("[data-undo]").getByRole("button", { name: "Undo" }).click();
    await expect(page.locator(`[data-tile][data-player="${id}"]:not([data-off])`).first()).toBeVisible();
    expect(await spots()).toEqual(before);

    const open = page.locator("button[data-schedule]:visible").first();
    await open.click();
    const panels = page.locator("[data-schedule-panel]:visible");
    await expect(panels.first()).toBeVisible();
    expect(await panels.first().locator("li").count()).toBeGreaterThan(7);
    await page.keyboard.press("Escape");
    await expect(panels).toHaveCount(0);
  });

// Chrome's own zoom makes the window smaller to the page: 125% on a 1366x768 laptop is 1093 wide, and on 1280x800, 1024.
for (const sport of SPORTS)
  test(`${sport}: zoomed in to 125% on a small laptop, no name or number is cut`, async ({ page }) => {
    for (const view of sport === "soccer" ? ["rows"] : ["boxes", "rows"])
      for (const [width, height] of [
        [1093, 530],
        [1024, 560],
      ]) {
        await page.setViewportSize({ width, height });
        await openDemo(page, query(sport, `&view=${view}&names=long`));
        const cut = () =>
          page.evaluate(() => {
            const over = (el: Element) => {
              const range = document.createRange();
              range.selectNodeContents(el);
              return range.getBoundingClientRect().right > el.closest("[data-tile]")!.getBoundingClientRect().right + 1;
            };
            const parts = [...document.querySelectorAll<HTMLElement>("[data-tile] :is(.pb-last, .pb-stats > *, td, .truncate)")];
            return parts
              .filter((el) => el.getClientRects().length && (over(el) || (el.matches(".pb-last") && el.scrollWidth > el.clientWidth + 1)))
              .map((el) => el.textContent);
          });
        await expect.poll(cut, { message: `${sport} ${view} at ${width}` }).toEqual([]);
        // The same with someone up.
        await page.locator("[data-tile]:not([data-off]) [data-face=rest]:visible").nth(2).click();
        await expect(page.locator("[data-tile][data-open]")).toHaveCount(1);
        await expect.poll(cut, { message: `${sport} ${view} at ${width}, one open` }).toEqual([]);
      }
  });
