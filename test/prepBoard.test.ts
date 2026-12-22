// @vitest-environment jsdom
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { FAKE_SPORTS, fakeGame, OPENED, type FakeSport } from "@/app/dev/styleguide/fakeGames";
import { createBoardWriter } from "@/components/live/boardWriter";
import { builtInBoard } from "@/components/live/layouts";
import type { BoardProps } from "@/components/live/parts";
import { chipText } from "@/components/live/prep/numbers";
import { StoryRail } from "@/components/live/prep/StoryRail";
import { cleanOrder } from "@/lib/live/prep/order";
import { matchup } from "@/lib/live/prep/info";
import { inOrder, moved, orderOf, startingSections, type Section } from "@/lib/live/prep/sections";

// The prep board (Jed, Dec 22): the sections, the saved order, what each box,
// row and open player shows, and that opening is a DOM flip that survives a
// view switch. How it fits a screen, and real dragging, are e2e/prepBoard.spec.ts.

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let host: HTMLElement;
let root: Root;
beforeEach(() => {
  host = document.body.appendChild(document.createElement("div"));
  root = createRoot(host);
});
afterEach(() => {
  act(() => root.unmount());
  host.remove();
});
const draw = (sport: FakeSport, props: Partial<BoardProps> = {}) => {
  const game = fakeGame(sport);
  const { Board } = builtInBoard(sport);
  act(() => root.render(createElement(Board, { away: game.away, home: game.home, rail: game.rail, view: "boxes", ...props })));
  return game;
};
const text = (el: Element | null | undefined) => (el?.textContent ?? "").replace(/\s+/g, " ");
const tile = (id: string) => host.querySelector<HTMLElement>(`[data-player="${id}"]`)!;
const names = (sections: Section[]) => sections.filter((s) => s.players.length && !s.hidden).map((s) => s.name);
const ids = (section: Section) => section.players.map((p) => p.player.id);

describe("sections", () => {
  it("names each sport's sections in order", () => {
    const of = (sport: FakeSport) => names(startingSections(fakeGame(sport).away.players, sport));
    expect(of("basketball")).toEqual(["Starters", "Bench"]);
    expect(of("baseball")).toEqual(["Batting order", "Bench", "Pitchers"]);
    expect(of("football")).toEqual(["Quarterback", "Running backs", "Receivers", "Front seven", "Secondary", "Kickers"]);
    expect(of("volleyball")).toEqual(["Starting six", "Libero", "Bench"]);
    expect(of("ice_hockey")).toEqual(["Line 1", "Line 2", "Line 3", "Defense pairs", "Goalies"]);
  });

  it("leaves nobody out, in any sport", () => {
    for (const sport of FAKE_SPORTS)
      for (const team of [fakeGame(sport).away, fakeGame(sport).home]) {
        const placed = new Set(startingSections(team.players, sport).flatMap(ids));
        expect([...placed].sort(), sport).toEqual(team.players.map((p) => p.id).sort());
      }
  });
});

describe("the saved order", () => {
  const { away } = fakeGame("basketball");
  const start = startingSections(away.players, "basketball");
  const [starter, bench] = [start[0].players[0], start[1].players[0]];

  it("moves a player between sections, and comes back the same from what was saved", () => {
    const next = moved(start, bench.id, { section: "start", index: 0 });
    expect(ids(next[0])[0]).toBe(bench.player.id);
    expect(ids(next[1])).not.toContain(bench.player.id);
    const saved = cleanOrder(JSON.parse(JSON.stringify(orderOf(next))));
    expect(inOrder(start, saved).map(ids)).toEqual(next.map(ids));
  });

  it("finds players by surname and number after a roster save gives them new ids, and puts a new one at the end", () => {
    const saved = orderOf(moved(start, starter.id, { section: "start", index: 3 }));
    const again = away.players.map((p) => ({ ...p, id: `new-${p.id}` }));
    const added = { ...away.players[0], id: "fresh", who: "newman|99", jersey: "99", last: "Newman" };
    const [first] = inOrder(startingSections([...again, added], "basketball"), saved);
    expect(ids(first)[3]).toBe(`new-${starter.player.id}`);
    expect(ids(first).at(-1)).toBe("fresh");
  });

  it("refuses anything that isn't an order", () => {
    for (const bad of [null, [], {}, "x", { start: "bell" }, { "bad key!": [] }, { start: [1] }, { start: ["x".repeat(121)] }, { start: Array(261).fill("a") }])
      expect(cleanOrder(bad)).toBeNull();
  });

  it("never puts a two-way player twice in one section, nor a lineman anywhere", () => {
    const football = startingSections(fakeGame("football").away.players, "football");
    expect(moved(football, "l-22:wr", { section: "back", index: 0 })).toBe(football);
    expect(moved(football, "l-72:line", { section: "front", index: 0 })).toBe(football);
  });
});

for (const view of ["boxes", "rows"] as const)
  describe(`the board in ${view}`, () => {
    it.each(FAKE_SPORTS)("%s: every player with both faces, nothing to fill in and no charts", (sport) => {
      const game = draw(sport, { view });
      const tiles = [...host.querySelectorAll<HTMLElement>("[data-tile]")];
      expect(new Set(tiles.map((t) => t.dataset.tile)).size).toBe(tiles.length);
      for (const player of [...game.away.players, ...game.home.players]) expect(tile(player.id), player.id).not.toBeNull();
      for (const t of tiles) expect(t.querySelector<HTMLElement>("[data-face=open]")!.hidden).toBe(true);
      expect(host.querySelector("input, textarea, select, svg, canvas, img, meter, progress, [contenteditable]")).toBeNull();
      expect(text(host)).not.toMatch(/tonight|fouls|pitch count|at-bats/i);
      // A missing number is left out, never a dash or a made-up zero.
      for (const el of host.querySelectorAll(".pb-stats b, .pb-row > b, .pb-body td")) expect(text(el)).not.toMatch(/^[-–—]$|NaN|undefined|null/);
    });

    it("numbers the batting order by where players are", () => {
      const { away } = fakeGame("baseball");
      const start = startingSections(away.players, "baseball");
      const ninth = start[0].players.at(-1)!;
      draw("baseball", { view, orders: { home: null, away: orderOf(moved(start, ninth.id, { section: "order", index: 0 })) } });
      expect(text(tile(ninth.player.id).querySelector(".pb-ord, .pb-no small"))).toBe("1");
      expect(text(tile(start[0].players[0].player.id).querySelector(".pb-ord, .pb-no small"))).toBe("2");
    });
  });

describe("storylines", () => {
  it.each(FAKE_SPORTS)("%s: every pinned one is on the rail, first on its open player, and on the box as a chip", (sport) => {
    const game = draw(sport);
    for (const story of game.rail.filter((s) => s.playerId)) {
      const own = game.rail.filter((s) => s.playerId === story.playerId);
      expect(text(tile(story.playerId!).querySelector("[data-face=open] .pb-notes"))).toContain(story.headline);
      expect(text(tile(story.playerId!).querySelector("[data-face=open] .pb-notes > :first-child"))).toContain(own[0].headline);
      const last = [...game.away.players, ...game.home.players].find((p) => p.id === story.playerId)!.last;
      expect(text(tile(story.playerId!).querySelector("[data-face=rest] .pb-chip"))).toBe(chipText(own[0].headline, last));
    }
    act(() => root.render(createElement(StoryRail, { away: game.away, home: game.home, rail: game.rail })));
    const rows = [...host.querySelectorAll("[data-stories] > [data-story]")].map(text);
    expect(rows).toHaveLength(game.rail.length);
    game.rail.forEach((story, i) => expect(rows[i]).toContain(story.headline));
    expect(text(host)).toContain("Matchup");
  });

  it("a chip drops the name the box already says", () => {
    expect(chipText("Bell needs 41 for 5th", "Bell")).toBe("Needs 41 for 5th");
    expect(chipText("Okafor has 8 straight", "Okafor")).toBe("8 straight");
    expect(chipText("Best start since 2011", "Bell")).toBe("Best start since 2011");
  });
});

describe("opening", () => {
  const writer = () => createBoardWriter(host, { arrange: builtInBoard("basketball").arrange });

  it("spans the row, shows the stat table, and stays open through a view switch and a new order", () => {
    const game = draw("basketball");
    const w = writer();
    for (const id of OPENED.basketball) w.openPlayer(id);
    const opened = tile(OPENED.basketball[0]);
    expect(opened.style.gridColumn).toMatch(/^1 \/ (13|-1|span 12)/);
    expect([...opened.querySelectorAll(".pb-body tbody th")].map(text)).toEqual(["Season", "Last 5", "Last game", "Totals"]);
    const start = startingSections(game.away.players, "basketball");
    draw("basketball", { view: "rows", orders: { home: null, away: orderOf(moved(start, start[0].players[2].id, { section: "bench", index: 1 })) } });
    expect(tile(OPENED.basketball[0])).toBe(opened);
    expect(opened.hasAttribute("data-open")).toBe(true);
    expect(opened.querySelector<HTMLElement>("[data-face=open]")!.hidden).toBe(false);
    expect(w.openKeys()).toHaveLength(2);
    w.destroy();
  });

  it("a called lineman gets a row at the bottom, gone again when closed; a two-way player opens once, with both jobs' stats", () => {
    draw("football");
    const w = createBoardWriter(host, { arrange: builtInBoard("football").arrange });
    const line = tile("l-72");
    expect(line.style.display).toBe("none");
    w.openPlayer("l-72");
    expect(line.style.display).toBe("");
    const rows = [...line.parentElement!.children].map((el) => parseInt((el as HTMLElement).style.gridRow) || 0);
    expect(parseInt(line.style.gridRow)).toBe(Math.max(...rows));
    w.closePlayer("l-72");
    expect(line.style.display).toBe("none");
    w.openPlayer("l-22");
    expect(host.querySelectorAll('[data-player="l-22"][data-open]')).toHaveLength(1);
    expect(host.querySelectorAll('[data-player="l-22"][data-open] .pb-body table')).toHaveLength(2);
    w.destroy();
  });
});

describe("missing numbers", () => {
  it("hides what an upload didn't have: no stats, no recent form, no matchup row", () => {
    const { away, home } = fakeGame("basketball");
    const bare = {
      ...away,
      record: null,
      streak: null,
      numbers: [],
      results: [],
      players: away.players.map((p) => ({ ...p, season: [], games: [], lead: [], more: [] })),
    };
    draw("basketball", { away: bare, rail: [] });
    const panel = host.querySelector("[data-side=away]")!;
    expect(panel.querySelector(".pb-stats, .pb-recent, .pb-chip, .pb-body table")).toBeNull();
    expect(matchup(bare, { ...home, record: null, streak: null, numbers: [], results: [] })).toEqual([]);
  });
});
