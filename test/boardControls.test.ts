// @vitest-environment jsdom
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { crowded, FAKE_SPORTS, fakeGame } from "@/app/dev/styleguide/fakeGames";
import { attachRemove, type Removed } from "@/components/live/remove";
import { attachSchedules, closeSchedules } from "@/components/live/schedule";
import { PrintSheets } from "@/components/print/PrintSheets";
import type { GameResult, LiveTeam } from "@/lib/live/board";
import { coachOf, dayOf, lastFive, nextTwo, sideFacts } from "@/lib/live/prep/info";
import { cleanOrder, cutFrom, goneFrom, isFlipped, NO_ORDERS, sizesOf, withCut, withFlip, withGone, withSizes, type BoardOrder } from "@/lib/live/prep/order";
import { layOut, place, resize, type Room } from "@/lib/live/prep/place";
import { inOrder, moved, orderKeeping, orderOf, removedAs, startingSections, stillOn } from "@/lib/live/prep/sections";
import { asLeft, partnerColumns, type PrintGame } from "@/lib/print/sheets";
import { storiesOn } from "@/lib/storylines/types";

// What Jed asked for on Dec 30: five last games every time, the next two, the
// coach under the team, the same blocks down both sides, and a board that can
// be flipped, resized and have people taken off it. In a real browser it's
// e2e/boardQuality.spec.ts. Every name is made up.

const { away, home, rail } = fakeGame("basketball");
const played = (n: number, result: string | null, when: GameResult["when"] = "past"): GameResult => ({
  date: `1/${n}`,
  opponent: `Team ${n}`,
  site: n % 2 ? "vs" : "at",
  result,
  league: false,
  today: when === "today",
  iso: `2027-01-${String(n).padStart(2, "0")}`,
  when,
});
const withGames = (results: GameResult[]): LiveTeam => ({ ...away, results });
const opponents = (games: GameResult[]) => games.map((game) => game.opponent);

describe("the last five and the next two", () => {
  it("are five, newest first, whenever five have been played, scored or not", () => {
    const scored = (n: number) => played(n, "W 50-40");
    expect(opponents(lastFive(withGames([1, 2, 3, 4, 5, 6, 7].map(scored))))).toEqual(["Team 7", "Team 6", "Team 5", "Team 4", "Team 3"]);
    // Only three have a score: what announcers reported as "only three show up".
    const some = lastFive(withGames([1, 2, 3, 4, 5, 6].map((n) => played(n, n > 3 ? "L 40-50" : null))));
    expect(opponents(some)).toEqual(["Team 6", "Team 5", "Team 4", "Team 3", "Team 2"]);
    expect(some.map((game) => Boolean(game.result))).toEqual([true, true, true, false, false]);
  });

  it("put a scored game before an unscored one when there isn't room for both, still in order", () => {
    const five = lastFive(withGames([1, 2, 3, 4, 5, 6].map((n) => played(n, n === 5 ? null : "W 50-40"))));
    expect(opponents(five)).toEqual(["Team 6", "Team 4", "Team 3", "Team 2", "Team 1"]);
  });

  it("never count today's game, or a later one that already has a score", () => {
    const team = withGames([played(1, "W 50-40"), played(2, null, "today"), played(3, null, "next"), played(4, null, "next"), played(5, null, "next")]);
    expect(opponents(lastFive(team))).toEqual(["Team 1"]);
    expect(opponents(nextTwo(team))).toEqual(["Team 3", "Team 4"]);
  });

  it("are as many as there are for a team that hasn't played five", () => {
    expect(lastFive(withGames([]))).toEqual([]);
    expect(nextTwo(withGames([played(1, "W 50-40")]))).toEqual([]);
  });

  it("say the day of the week, whatever the time zone", () => {
    expect(dayOf(played(8, null))).toBe("Fri 1/8");
    expect(dayOf({ ...played(8, null), iso: undefined })).toBe("1/8");
  });
});

describe("the head coach", () => {
  const coach = (line: string | null, more: Partial<LiveTeam> = {}) => coachOf({ ...away, coach: line, cards: [], storylines: [], ...more });

  it("is read into a name, a record and years, in any order", () => {
    const whole = { name: "Dana Whitlow", record: "171-98", years: "9th year", more: [] };
    expect(coach("Dana Whitlow, 9th year, 171-98")).toEqual(whole);
    expect(coach("Coach: Dana Whitlow (171-98, 9th year)")).toEqual(whole);
    expect(coach("Dana Whitlow")).toEqual({ ...whole, record: null, years: null });
    expect(coach(null)).toBeNull();
  });

  it("has storylines that name them, and not one about a player with the same last name", () => {
    expect(coach("Dana Whitlow", { storylines: ["Whitlow is 2 wins from 200.", "Bell needs 41 points"] })!.more).toEqual(["Whitlow is 2 wins from 200"]);
    const child = { ...away.players[0], first: "Robin", last: "Whitlow" };
    expect(coach("Dana Whitlow", { players: [child], storylines: ["Robin Whitlow leads the league", "Whitlow averages 21 a game"] })!.more).toEqual([]);
    const said = ["Coach Whitlow is 2 wins from 200"];
    expect(coach("Dana Whitlow", { players: [child], storylines: said })!.more).toEqual(said);
  });

  it("isn't an ordinary word that happens to be their name", () => {
    expect(coach("Rob Young", { storylines: ["A young bench: six sophomores", "Young won it all in 2019"] })!.more).toEqual(["Young won it all in 2019"]);
  });
});

describe("down each side", () => {
  it("has the same blocks for both teams in every sport, though one team has less", () => {
    for (const sport of FAKE_SPORTS)
      for (const data of ["full", "some", "none"] as const) {
        const game = fakeGame(sport, "boxes", data);
        const facts = sideFacts(game.away, game.home, sport);
        for (const block of ["leaders", "stats"] as const)
          expect(
            facts.away[block].map((fact) => fact.label),
            sport,
          ).toEqual(facts.home[block].map((fact) => fact.label));
        // Never a row neither team has anything for.
        facts.away.stats.forEach((fact, i) => expect(fact.value ?? facts.home.stats[i].value, `${sport} ${fact.label}`).toBeTruthy());
        if (data === "full") expect(facts.away.stats).toHaveLength(4);
      }
  });
});

describe("what's kept with a board", () => {
  it("comes back the same from what was saved: who and what was taken off, the sizes, and the flip", () => {
    const saved = cleanOrder(
      JSON.parse(JSON.stringify({ ...withGone(["bell|3"]), ...withCut(["fake:1"]), ...withSizes({ start: 1.5, bench: 0, other: 1 }), ...withFlip(true) })),
    );
    expect([...goneFrom(saved)]).toEqual(["bell|3"]);
    expect([...cutFrom(saved)]).toEqual(["fake:1"]);
    expect(sizesOf(saved)).toEqual({ start: 1.5, bench: 0 });
    expect(isFlipped({ home: saved, away: null })).toBe(true);
    expect(isFlipped({ home: withFlip(false), away: saved })).toBe(false);
  });

  it("ignores a size that isn't one, and keeps the rest within reason", () => {
    expect(sizesOf({ xSize: ["start:nope", "bench", ":2", "order:99", "pitch:0.001"] })).toEqual({ order: 20, pitch: 0.05 });
    expect(sizesOf(null)).toEqual({});
  });

  it("has room for a whole football roster ordered twice and all taken off", () => {
    const names = Array.from({ length: 60 }, (_, i) => `player${i}|${i}`);
    const order: BoardOrder = { ...withGone(names), a: names, b: names, c: names, d: names };
    expect(cleanOrder(order)).toEqual(order);
  });

  it("takes a player out of every section and leaves the others where they were", () => {
    const start = startingSections(away.players, "basketball");
    const out = away.players[0];
    const left = inOrder(start, { ...orderOf(start), ...withGone([removedAs(out)]) });
    expect(left.flatMap((s) => s.players.map((p) => p.player.id))).toEqual(
      start.flatMap((s) => s.players.map((p) => p.player.id)).filter((id) => id !== out.id),
    );
    expect(stillOn(away.players, withGone([removedAs(out)]))).toHaveLength(away.players.length - 1);
    expect(stillOn(away.players, null)).toBe(away.players);
  });

  it("brings a player back to where they were, though someone was dragged while they were off", () => {
    const start = startingSections(away.players, "basketball");
    const [first] = start[0].players;
    const sub = start[1].players[2];
    // Up from the bench to second, then off.
    let order: BoardOrder = orderOf(moved(start, sub.id, { section: start[0].key, index: 1 }));
    order = { ...order, ...withGone([removedAs(sub.player)]) };
    const shown = inOrder(start, order);
    order = { ...order, ...orderKeeping(moved(shown, first.id, { section: start[0].key, index: 3 }), start, order) };
    expect(inOrder(start, order)[0].players.map((p) => p.id)).not.toContain(sub.id);
    const back = inOrder(start, { ...order, ...withGone([]) });
    expect(back[0].players.map((p) => p.id)).toContain(sub.id);
    // Still right after the player they were next to, wherever that one went.
    expect(back[0].players.findIndex((p) => p.id === sub.id)).toBe(back[0].players.findIndex((p) => p.id === first.id) + 1);
    expect(back.flatMap((s) => s.players)).toHaveLength(start.flatMap((s) => s.players).length);
  });

  it("tells brothers without numbers apart", () => {
    const [one, two] = ["Ari", "Ben"].map((first) => ({ ...away.players[0], id: first, first, last: "Quill", jersey: "", who: undefined }));
    expect(stillOn([one, two], withGone([removedAs(one)])).map((p) => p.first)).toEqual(["Ben"]);
  });
});

describe("dragging the line between two sections", () => {
  const room: Room = { view: "boxes", width: 480, height: 620, open: () => 0 };
  const setup = (sport: (typeof FAKE_SPORTS)[number], size = 0) => {
    const game = crowded(fakeGame(sport), size);
    const panel = layOut(startingSections(game.away.players, sport), "boxes", { width: 480 });
    const items = panel.children;
    return { items, cols: panel.cols, bands: items.flatMap((item, i) => (item.kind === "band" ? [i] : [])) };
  };
  const shape = (sport: Parameters<typeof setup>[0], by: number, size = 0) => {
    const { items, cols, bands } = setup(sport, size);
    const before = place(items, cols, () => false, room);
    const made = resize(items, cols, () => false, room, bands[1], by);
    const after = place(
      items.map((item, i) => (made?.has(i) ? { ...item, weight: made.get(i) } : item)),
      cols,
      () => false,
      room,
    );
    return { before, after, made };
  };

  it("gives one what the other loses, and moves nobody else", () => {
    const { before, after } = shape("volleyball", 40);
    const height = (placing: typeof before, k: number) => placing.runs[k].rows * (placing.runs[k].row ?? 0);
    expect(height(after, 0) - height(before, 0)).toBeGreaterThan(30);
    expect(height(before, 1) - height(after, 1)).toBeGreaterThan(30);
    expect(Math.abs(height(after, 2) - height(before, 2))).toBeLessThan(2);
    expect(after.over).toBe(0);
  });

  it("never pushes anyone off the board, however far it's dragged", () => {
    for (const sport of FAKE_SPORTS)
      for (const by of [-2000, -200, -30, 30, 200, 2000])
        for (const size of [0, 40]) expect(shape(sport, by, size).after.over, `${sport} ${by} ${size}`).toBeLessThanOrEqual(shape(sport, by, size).before.over);
  });

  it("has nothing to take from above the first section", () => {
    const { items, cols, bands } = setup("basketball");
    expect(resize(items, cols, () => false, room, bands[0], 40)).toBeNull();
  });
});

describe("a double click", () => {
  let root: HTMLElement;
  let taken: Removed[];
  let stop: () => void;
  beforeEach(() => {
    document.body.innerHTML = `<main>
      <article data-tile="w-3" data-player="p3"><button data-face="rest">Bell</button><div data-face="open"><p data-check="fact">A fact</p><button data-close>×</button></div></article>
      <article data-tile="w-5" data-player="p5"><button data-face="rest">Reyes</button></article>
      <li data-story-key="s1" data-check="story">A storyline</li>
      <button data-schedule="away">Next 2</button></main>`;
    root = document.querySelector("main")!;
    taken = [];
    stop?.();
    stop = attachRemove(root, (what) => taken.push(what));
  });
  const click = (selector: string, at: number, x = 10) => {
    const event = new MouseEvent("click", { bubbles: true, cancelable: true, detail: 1, clientX: x, clientY: 10 });
    Object.defineProperty(event, "timeStamp", { value: at });
    root.querySelector(selector)!.dispatchEvent(event);
  };

  it("takes off what the first click was on, though something else is under the second", () => {
    click("[data-tile=w-3] [data-face=rest]", 1000);
    click("[data-tile=w-5] [data-face=rest]", 1200);
    expect(taken).toEqual([{ kind: "player", id: "p3" }]);
  });

  it("takes off a storyline, after its own check-off has run", () => {
    vi.useFakeTimers();
    click("[data-story-key]", 1000);
    click("[data-story-key]", 1200);
    expect(taken).toEqual([]);
    vi.runAllTimers();
    vi.useRealTimers();
    expect(taken).toEqual([{ kind: "story", key: "s1" }]);
  });

  it("isn't two slow clicks, two clicks apart, or a click and a ×", () => {
    click("[data-tile=w-3] [data-face=rest]", 1000);
    click("[data-tile=w-3] [data-face=rest]", 1600);
    click("[data-tile=w-5] [data-face=rest]", 3000);
    click("[data-tile=w-5] [data-face=rest]", 3100, 90);
    click("[data-tile=w-3] [data-face=rest]", 5000);
    click("[data-close]", 5100);
    expect(taken).toEqual([]);
  });

  it("takes nobody off from an open player's facts or the schedule button", () => {
    for (const selector of ["[data-check=fact]", "[data-schedule]"]) {
      click(selector, 1000);
      click(selector, 1100);
    }
    expect(taken).toEqual([]);
  });
});

describe("the full schedule", () => {
  it("opens and closes with its button, one team's at a time, and gives focus back", () => {
    document.body.innerHTML = `<main>
      <button data-schedule="away" aria-expanded="false">A</button><button data-schedule="home" aria-expanded="false">B</button><p>Board</p>
      <section data-schedule-panel="away" hidden><button data-schedule-close>×</button></section>
      <section data-schedule-panel="home" hidden></section></main>`;
    const root = document.querySelector("main")!;
    const stop = attachSchedules(root);
    const open = () => [...root.querySelectorAll<HTMLElement>("[data-schedule-panel]:not([hidden])")].map((el) => el.dataset.schedulePanel);
    const button = (side: string) => root.querySelector<HTMLElement>(`[data-schedule=${side}]`)!;
    button("away").click();
    expect(open()).toEqual(["away"]);
    expect(button("away").getAttribute("aria-expanded")).toBe("true");
    button("home").click();
    expect(open()).toEqual(["home"]);
    button("home").click();
    expect(open()).toEqual([]);
    button("away").click();
    root.querySelector<HTMLElement>("[data-schedule-close]")!.focus();
    expect(closeSchedules(root)).toBe(true);
    expect(document.activeElement).toBe(button("away"));
    expect(closeSchedules(root)).toBe(false);
    button("away").click();
    root.querySelector("p")!.click();
    expect(open()).toEqual([]);
    stop();
  });
});

describe("on paper", () => {
  it("leaves off whoever and whatever was taken off the screen", () => {
    const out = away.players[0];
    const story = storiesOn(rail, "home")[0];
    const game: PrintGame = {
      ...fakeGame("basketball"),
      matchup: "Away at Home",
      when: "Friday",
      orders: { ...NO_ORDERS, away: withGone([removedAs(out)]), home: withCut([story.key]) },
    };
    for (const kind of ["mine", "partner"] as const) {
      document.body.innerHTML = renderToStaticMarkup(createElement(PrintSheets, { game, kind }));
      expect(document.body.textContent).not.toContain(story.headline);
    }
    expect(partnerColumns(game)[0].players.map((p) => p.id)).not.toContain(out.id);
    expect(partnerColumns(game)[1].players).toHaveLength(home.players.length);
    expect(asLeft({ ...game, orders: NO_ORDERS }).rail).toBe(game.rail);
  });
});
