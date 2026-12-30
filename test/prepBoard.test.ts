// @vitest-environment jsdom
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { crowded, FAKE_SPORTS, fakeGame, OPENED, type FakeSport } from "@/app/dev/styleguide/fakeGames";
import { createBoardWriter } from "@/components/live/boardWriter";
import { builtInBoard } from "@/components/live/layouts";
import type { BoardProps } from "@/components/live/parts";
import { bioOf, chipText, nameRoom, oneNumber } from "@/components/live/prep/numbers";
import { BesideStories } from "@/components/live/prep/StoryBoards";
import { storiesOn } from "@/lib/storylines/types";
import { cleanOrder } from "@/lib/live/prep/order";
import { matchup } from "@/lib/live/prep/info";
import type { LivePlayer } from "@/lib/live/board";
import { leaders, playerNumbers, readLine, type StatKind } from "@/lib/live/prep/stats";
import { layOut, place, type Room } from "@/lib/live/prep/place";
import { hasUnits, inOrder, moved, onTab, orderOf, startingSections, type Section } from "@/lib/live/prep/sections";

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

describe("football's two tabs", () => {
  const start = startingSections(fakeGame("football").away.players, "football");
  const shown = (sections: Section[]) => names(sections);

  it("only football has them", () => {
    expect(FAKE_SPORTS.filter(hasUnits)).toEqual(["football"]);
  });

  it("puts the offense and its kickers on one, the defense on the other, and nobody on neither", () => {
    expect(shown(onTab(start, "offense"))).toEqual(["Quarterback", "Running backs", "Receivers", "Kickers"]);
    expect(shown(onTab(start, "defense"))).toEqual(["Front seven", "Secondary"]);
    for (const unit of ["offense", "defense"] as const) expect(onTab(start, unit).flatMap(ids).sort()).toEqual(start.flatMap(ids).sort());
    const returner = startingSections([made("1", "Vance", "4", "KR"), made("2", "Quill", "8", "QB")], "football");
    for (const unit of ["offense", "defense"] as const)
      expect(
        onTab(returner, unit)
          .filter((s) => !s.hidden)
          .flatMap(ids),
      ).toContain("1");
  });

  it("shows one team's offense against the other's defense, the away team's first", () => {
    const resting = (side: string) => [...host.querySelectorAll<HTMLElement>(`[data-side=${side}] .pb-band:not([data-off])`)].map(text);
    draw("football");
    expect(resting("away")).toContain("Quarterback");
    expect(resting("away")).not.toContain("Secondary");
    expect(resting("home")).toEqual(["Front seven", "Secondary"]);
    expect(text(host.querySelector("[data-side=away] header strong"))).toBe("offense");
    draw("football", { ball: "home" });
    expect(resting("away")).toEqual(["Front seven", "Secondary"]);
    expect(resting("home")).toContain("Quarterback");
  });

  it("a drag on one tab keeps the order of the other", () => {
    const back = start.find((s) => s.key === "back")!;
    const first = orderOf(moved(onTab(start, "defense"), back.players[2].id, { section: "back", index: 0 }));
    const offense = onTab(inOrder(start, first), "offense");
    const wr = offense.find((s) => s.key === "wr")!;
    const both = inOrder(start, orderOf(moved(offense, wr.players[1].id, { section: "wr", index: 0 })));
    expect(ids(both.find((s) => s.key === "back")!)[0]).toBe(back.players[2].player.id);
    expect(ids(both.find((s) => s.key === "wr")!)[0]).toBe(wr.players[1].player.id);
  });

  it("nobody can be dragged to the side that isn't up", () => {
    const offense = onTab(start, "offense");
    expect(moved(offense, "l-9:qb", { section: "back", index: 0 })).toBe(offense);
  });

  it("a name from the other tab opens on this one, at the bottom, and is gone again when closed", () => {
    draw("football");
    const w = createBoardWriter(host, { arrange: builtInBoard("football").arrange });
    const back = tile("l-94");
    expect(back.style.display).toBe("none");
    w.openPlayer("l-94");
    expect(back.style.display).toBe("");
    const rows = [...back.parentElement!.children].map((el) => parseInt((el as HTMLElement).style.gridRow) || 0);
    expect(parseInt(back.style.gridRow)).toBe(Math.max(...rows));
    w.closePlayer("l-94");
    expect(back.style.display).toBe("none");
    w.destroy();
  });
});

describe("fitting with no scrolling", () => {
  /** A team's panel worked out for a height, with these many of its first players open at 180px each. */
  const fit = (sport: FakeSport, view: "boxes" | "rows", height: number, { open = 0, size = 0, side = "away" as "away" | "home", from = 0 } = {}) => {
    const team = crowded(fakeGame(sport), size)[side];
    const { cols, children } = layOut(onTab(startingSections(team.players, sport), hasUnits(sport) ? "offense" : null), view, []);
    const items = children.map((c) => ({ ...c, len: c.kind === "tile" ? nameRoom(c.placed.player.last) : 0 }));
    const tiles = items.flatMap((c, i) => (c.kind === "tile" && !c.hidden ? [i] : []));
    const opened = new Set(tiles.slice(from, from + open));
    const room: Room = { view, width: 550, height, open: () => 180 };
    return { items, tiles, opened, cols, ...place(items, cols, (i) => opened.has(i), room) };
  };

  it.each(FAKE_SPORTS)("%s: everyone keeps their numbers with nobody open", (sport) => {
    for (const view of ["boxes", "rows"] as const) {
      const { small, over, tiles, spots } = fit(sport, view, 640);
      expect(over, view).toBe(0);
      expect(small.some(Boolean), view).toBe(false);
      expect(
        tiles.every((i) => spots[i]),
        view,
      ).toBe(true);
    }
  });

  it("backups go down to a number and a surname first, and everyone is still there", () => {
    for (const view of ["boxes", "rows"] as const) {
      const { items, tiles, opened, small, spots, over } = fit("basketball", view, 600, { open: 2, size: 24 });
      expect(over).toBe(0);
      expect(tiles.every((i) => spots[i])).toBe(true);
      expect(small.some(Boolean)).toBe(true);
      const at = (i: number) => (items[i] as { index: number; section: Section }).index;
      const bench = tiles.filter((i) => !opened.has(i) && (items[i] as { section: Section }).section.key === "bench");
      const lastKept = Math.max(...bench.filter((i) => !small[i]).map(at), -1);
      for (const i of bench.filter((b) => small[b])) expect(at(i)).toBeGreaterThan(lastKept);
    }
  });

  it("nothing overlaps: one place each, whatever is open", () => {
    for (const sport of FAKE_SPORTS)
      for (const view of ["boxes", "rows"] as const)
        for (const size of [0, 60])
          for (const open of [0, 1, 3]) {
            const { spots, template } = fit(sport, view, 620, { open, size });
            const taken = new Set<string>();
            for (const spot of spots) {
              if (!spot) continue;
              expect(spot.row).toBeLessThanOrEqual(template.split(/ (?![^(]*\))/).length);
              const [from, to] = spot.column.split(" / ").map(Number);
              expect(from).toBeGreaterThanOrEqual(1);
              expect(to).toBeLessThanOrEqual(61);
              for (let c = from; c < to; c++) {
                expect(taken.has(`${spot.row}:${c}`), `${sport} ${view} ${size} ${open}`).toBe(false);
                taken.add(`${spot.row}:${c}`);
              }
            }
          }
  });

  it("keeps each section's band over its own players, in a row two sections share too", () => {
    let shared = 0;
    for (const sport of FAKE_SPORTS)
      for (const side of ["away", "home"] as const)
        for (const [open, from] of [[0, 0], ...Array.from({ length: 6 }, (_, i) => [1, i]), [3, 0]]) {
          const { items, spots, small } = fit(sport, "boxes", 640, { open, from, side });
          const range = (i: number) => spots[i]!.column.split(" / ").map(Number);
          const bands = items.flatMap((c, i) => (c.kind === "band" && spots[i] ? [i] : []));
          for (const b of bands) {
            const others = bands.filter((o) => o !== b && spots[o]!.row === spots[b]!.row);
            if (!others.length) continue;
            shared++;
            const [left, right] = range(b);
            for (const o of others) expect(range(o)[0] >= right || range(o)[1] <= left, `${sport} ${side} ${open} bands`).toBe(true);
            const key = (i: number) => (items[i] as { section: Section }).section.key;
            for (const i of items.keys())
              if (items[i].kind === "tile" && items[i].row === items[b].row && spots[i] && !small[i] && key(i) === key(b) && spots[i]!.column !== "1 / 61")
                expect(range(i)[0] >= left && range(i)[1] <= right, `${sport} ${side} ${open} from ${from}: ${key(b)}`).toBe(true);
          }
        }
    expect(shared).toBeGreaterThan(0);
  });

  it("never shrinks one player alone in Rows: that line is as tall as their numbers were", () => {
    for (const sport of FAKE_SPORTS)
      for (const size of [0, 24, 45, 60])
        for (const height of [560, 637, 700])
          for (const open of [0, 1, 2, 3]) {
            const { items, small, over } = fit(sport, "rows", height, { open, size });
            if (over) continue;
            const by = new Map<string, number>();
            small.forEach(
              (s, i) => s && by.set((items[i] as { section: Section }).section.key, (by.get((items[i] as { section: Section }).section.key) ?? 0) + 1),
            );
            expect(
              [...by].filter(([, n]) => n === 1),
              `${sport} ${size} ${height} ${open}`,
            ).toEqual([]);
          }
  });

  it("says how much is over when even that isn't enough, so the panel is drawn smaller", () => {
    expect(fit("football", "boxes", 200, { open: 3, size: 110 }).over).toBeGreaterThan(0);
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

describe("volleyball stats per set", () => {
  it("rest on the board under their own label, and never mix with per-match games", () => {
    const player = {
      position: "L",
      lead: [],
      more: [],
      season: ["D/S 5.48, ACE 25, K/S 0.00"],
      games: [
        { date: "2026-10-01", opponent: "Oakes", line: "K 0, D 23, SA 1" },
        { date: "2026-10-03", opponent: "Danby", line: "K 0, D 25, SA 1" },
      ],
    } as unknown as LivePlayer;
    const { rest, tables } = playerNumbers(player, "libero", "volleyball");
    expect(rest.filter(Boolean)[0]).toEqual({ label: "D/S", value: "5.48" });
    const dig = tables[0].cols.findIndex((c) => c.label === "DIG");
    expect(tables[0].rows.find((row) => row.name === "Season")?.cells[dig]).toBeNull();
    expect(tables[0].cols.map((c) => c.label)).toContain("D/S");
  });
});

describe("backups", () => {
  const backup = {
    player: { grade: "Fr.", height: "6-3", weight: "241", hometown: "Yuma, Ariz.", facts: ["Walk-on"] } as unknown as LivePlayer,
    position: "DE",
  };

  it("say who they are when they have no numbers, and only what the roster gave", () => {
    expect(bioOf(backup as Parameters<typeof bioOf>[0])).toEqual(["DE · Fr.", "6-3 · 241", "Yuma, Ariz.", "Walk-on"]);
    const bare = { player: { grade: "", height: "", weight: "", hometown: null, facts: [] } as unknown as LivePlayer, position: "" };
    expect(bioOf(bare as Parameters<typeof bioOf>[0])).toEqual([]);
  });

  it("keep one real number when shrunk to a name", () => {
    const numbers = { rest: [{ label: "TD", value: "0" }, null, { label: "YDS", value: "52" }], recent: null, tables: [], other: null };
    expect(oneNumber(numbers as unknown as Parameters<typeof oneNumber>[0])).toBe("52 YDS");
    expect(oneNumber({ ...numbers, rest: [] })).toBe("");
  });
});

describe("storylines", () => {
  it.each(FAKE_SPORTS)("%s: every pinned one is told once beside the players and first on its open player", (sport) => {
    const game = draw(sport);
    for (const story of game.rail.filter((s) => s.playerId)) {
      const own = game.rail.filter((s) => s.playerId === story.playerId);
      expect(text(tile(story.playerId!).querySelector("[data-face=open] .pb-notes"))).toContain(story.headline);
      expect(text(tile(story.playerId!).querySelector("[data-face=open] .pb-notes > :first-child"))).toContain(own[0].headline);
    }
    const { away, home, rail } = game;
    const beside = (stories = rail) => act(() => root.render(createElement(BesideStories, { away, home, sport, rail: stories }, createElement("main"))));
    beside();
    const rows = (box: Element) => [...box.querySelectorAll("[data-stories] > [data-story]")].map(text);
    // One down each side, the players between them; each player's storyline starts with their number.
    expect([...host.firstElementChild!.children].map((el) => el.getAttribute("data-side") ?? el.tagName)).toEqual(["away", "MAIN", "home"]);
    for (const team of [away, home]) {
      const own = storiesOn(rail, team.side);
      const shown = rows(host.querySelector(`.pb-told[data-side=${team.side}]`)!);
      expect(shown).toHaveLength(12);
      own.forEach((story, i) => expect(shown[i]).toContain(`${team.players.find((p) => p.id === story.playerId)?.jersey ?? ""}${story.headline}`));
    }
    // A team with nothing pinned leaves its room to the players.
    beside(storiesOn(rail, "home"));
    expect([...host.firstElementChild!.children].map((el) => el.getAttribute("data-side") ?? el.tagName)).toEqual(["MAIN", "home"]);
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
    expect(opened.style.gridColumn).toBe("1 / 61");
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

/** A made-up player with these season lines. */
const made = (id: string, last: string, jersey: string, position = "", more: Partial<LivePlayer> = {}): LivePlayer => ({
  ...fakeGame("basketball").away.players[0],
  id,
  last,
  jersey,
  position,
  who: `${last.toLowerCase()}|${jersey}`,
  starter: false,
  season: [],
  games: [],
  lead: [],
  more: [],
  facts: [],
  ...more,
});
const rested = (line: string, kind: StatKind, sport: string) =>
  playerNumbers(made("p", "Vance", "4", "", { season: [line] }), kind, sport).rest.map((cell) => cell && `${cell.value} ${cell.label}`);

describe("a surname's size", () => {
  it("gives wide letters more room, so a name like Newman isn't cut", () => {
    expect(nameRoom("Newman")).toBeGreaterThan(nameRoom("Vernon"));
    expect(nameRoom("Vernon")).toBe(6);
    expect(nameRoom("Kim")).toBe(5);
  });
});

describe("a saved order and a roster that isn't tidy", () => {
  it("keeps two players who share a surname and have no numbers", () => {
    const start = startingSections([made("1", "Quill", ""), made("2", "Quill", ""), made("3", "Vance", "4")], "basketball");
    const saved = orderOf(moved(start, "3:bench", { section: "start", index: 0 }));
    expect(inOrder(start, saved).map(ids)).toEqual([["3"], ["1", "2"]]);
  });

  it("keeps hockey's lines when another starter is marked or a forward is added", () => {
    const forwards = Array.from({ length: 12 }, (_, i) => made(`f${i}`, `Fwd${"abcdefghijkl"[i]}`, String(i + 1), "F"));
    const start = startingSections(forwards, "ice_hockey");
    const next = moved(start, "f0:line1", { section: "line3", index: 0 });
    const lines = (players: LivePlayer[]) => inOrder(startingSections(players, "ice_hockey"), orderOf(next)).slice(0, 4).map(ids);
    expect(lines(forwards.map((p, i) => (i === 11 ? { ...p, starter: true } : p)))).toEqual(next.slice(0, 4).map(ids));
    const added = lines([made("new", "Newman", "99", "F"), ...forwards]);
    expect(added.map((line) => line.filter((id) => id !== "new"))).toEqual(next.slice(0, 4).map(ids));
    expect(added.flat()).toContain("new");
  });

  it("moves a player nobody dragged when their position is corrected", () => {
    const team = (position: string) => startingSections([made("1", "Vance", "4", position), made("2", "Quill", "8", "WR")], "football");
    const now = inOrder(team("DB"), orderOf(team("WR")));
    expect(ids(now.find((s) => s.key === "wr")!)).toEqual(["2"]);
    expect(ids(now.find((s) => s.key === "back")!)).toEqual(["1"]);
  });

  it("shows the stats of the section a player was dragged to", () => {
    const kind = (sport: string, player: LivePlayer, from: string, to: string) =>
      moved(startingSections([player], sport), `${player.id}:${from}`, { section: to, index: 0 }).find((s) => s.key === to)!.players[0].kind;
    expect(kind("volleyball", made("1", "Vance", "4", "L"), "libero", "bench")).toBe("volley");
    expect(kind("baseball", made("1", "Vance", "4", "P"), "pitch", "bench")).toBe("bat");
    expect(kind("ice_hockey", made("1", "Vance", "4", "G"), "goalies", "line2")).toBe("skater");
  });
});

describe("reading what uploads print", () => {
  it("doesn't divide per-game averages by games again, or call them totals", () => {
    const line = "GP 17, MIN 28.1, PTS 16.9, REB 5.1, AST 2.6";
    expect(rested(line, "hoops", "basketball")).toEqual(["16.9 PPG", "5.1 RPG", "2.6 APG"]);
    const { tables } = playerNumbers(made("p", "Vance", "4", "", { season: [line] }), "hoops", "basketball");
    expect(tables[0].rows.map((row) => row.name)).toEqual(["Season"]);
    // Volleyball counts half a block, so a decimal there is still a total.
    expect(rested("MP 10, K 120, D 80, TB 12.5", "volley", "volleyball")).toEqual(["12.0 K", "8.0 DIG", "1.3 BLK"]);
  });

  it("reads MP as minutes in basketball", () => {
    expect(rested("G 17, GS 17, MP 480, PTS 287, TRB 86, AST 44", "hoops", "basketball")).toEqual(["16.9 PPG", "5.1 RPG", "2.6 APG"]);
  });

  it("ties each AVG to the column before it", () => {
    expect(rested("GP 17, MIN 480, AVG 28.2, TOT 86, AVG 5.1, AST 34, PTS 287, AVG 16.9", "hoops", "basketball")).toEqual(["16.9 PPG", "5.1 RPG", "2.0 APG"]);
    expect(rested("Rushing: CAR 143, YDS 1204, AVG 8.4", "rush", "football")).toEqual(["143 CAR", "1204 YDS", null]);
  });

  it("keeps a thousands comma in its number", () => {
    expect(rested("Rushing: CAR 143, YDS 1,204, TD 9", "rush", "football")).toEqual(["143 CAR", "1,204 YDS", "9 TD"]);
    expect(rested("Punting: GP 11, PUNTS 28, AVG 32.4, LNG 44, IN 20 3", "punt", "football")).toContain("3 IN20");
    expect(rested("CAR 143,YDS 1,204,TD 9", "rush", "football")).toEqual(["143 CAR", "1,204 YDS", "9 TD"]);
  });

  it("reads a table with a general heading by its columns, and leaves scoring and return tables alone", () => {
    expect(rested("Season Stats: AVG .350, AB 80, HR 7, RBI 22", "bat", "baseball")).toEqual([".350 AVG", "7 HR", "22 RBI"]);
    expect(rested("Season Stats: AVG .350, AB 80, HR 7, RBI 22", "pitch", "baseball")).toEqual([null, null, null]);
    expect(rested("Scoring: TD 4, PAT 0, FG 0, PTS 24", "kick", "football")).toEqual([null, null, null]);
    expect(rested("Kick Returns: REC 3, YDS 88", "rec", "football")).toEqual([null, null, null]);
  });

  it("reads a heading with a year or parentheses in it", () => {
    expect(readLine("2026-27 Season (League): GP 17, PTS 287")).toEqual({
      table: "2026-27 Season (League)",
      cells: new Map([
        ["GP", "17"],
        ["PTS", "287"],
      ]),
    });
  });

  it("shows a two-way receiver's pass breakups", () => {
    for (const line of ["Defense: TKL 30, INT 3, PBU 8", "INT 3, PBU 8"]) {
      const player = made("p", "Vance", "4", "WR/CB", { season: ["Receiving: REC 20, YDS 300", line] });
      const labels = playerNumbers(player, "rec", "football").tables.map((table) => table.cols.map((col) => col.label));
      expect(labels, line).toHaveLength(2);
      expect(labels[1], line).toContain("PBU");
    }
  });
});

describe("totals among averages", () => {
  const team = [
    made("1", "Total", "1", "G", { season: ["PTS 200"] }),
    made("2", "Vance", "2", "G", { season: ["GP 10, PTS 250"] }),
    made("3", "Quill", "3", "G", { season: ["GP 10, PTS 150"] }),
  ];

  it("never ranks a total against an average", () => {
    expect(leaders(team, "basketball")).toEqual([["Points", "Vance 25.0"]]);
  });

  it("never ranks kills a set against kills a match", () => {
    const hitters = [
      made("1", "Sets", "1", "OH", { season: ["K/S 4.31"] }),
      made("2", "Match", "2", "OH", { season: ["K/M 9.0"] }),
      made("3", "Third", "3", "OH", { season: ["K/S 2.10"] }),
    ];
    expect(leaders(hitters, "volleyball")).toContainEqual(["Kills", "Sets 4.31"]);
  });

  it("says what it is in its Rows column", () => {
    const { away } = fakeGame("basketball");
    draw("basketball", { view: "rows", away: { ...away, players: team }, rail: [] });
    expect(text(host.querySelector("[data-side=away] .pb-band"))).toContain("PPG");
    expect(["1", "2"].map((id) => text(tile(id).querySelector(".pb-row > b")))).toEqual(["200PTS", "25.0"]);
  });
});

it("a team whose players arrive with Refresh info can be dragged too", () => {
  const { away } = fakeGame("basketball");
  const onOrder = () => undefined;
  draw("basketball", { away: { ...away, players: [] }, onOrder });
  draw("basketball", { onOrder });
  const face = tile(away.players[0].id).querySelector<HTMLElement>("[data-face=rest]")!;
  act(() => void face.dispatchEvent(new KeyboardEvent("keydown", { key: " ", bubbles: true, cancelable: true })));
  expect(host.querySelectorAll("[data-lifted]")).toHaveLength(1);
});
