// @vitest-environment jsdom
import { createElement, type ComponentProps } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { FAKE_SPORTS } from "@/app/dev/styleguide/fakeGames";
import { attachCheckOff, itemKey } from "@/components/live/checkOff";
import { builtInBoard } from "@/components/live/layouts";
import { BesideStories } from "@/components/live/prep/StoryBoards";
import { createGrays } from "@/lib/live/said/grays";
import { ID, itemsOf, shortId } from "@/lib/live/said/items";
import { heardGame, play } from "./said/harness";

// Both laptops in a booth, clicks and voice all have to call an item the same thing (Jed, Jan 1). Here the names
// come from the drawn board, and have to be the ones worked out from the game.

describe.each(FAKE_SPORTS.map((sport) => [sport]))("the names of what's on the board: %s", (sport) => {
  const game = heardGame(sport);
  const { Board } = builtInBoard(sport);
  const known = new Set(itemsOf(game).map((item) => item.key));

  it.each(["boxes", "rows"] as const)("in %s, every open tile's stat and fact, team stat and leader is one voice can gray", (view) => {
    document.body.innerHTML = `<div data-live-board>${renderToStaticMarkup(
      createElement(
        BesideStories,
        { away: game.away, home: game.home, rail: game.rail, sport } as ComponentProps<typeof BesideStories>,
        createElement(Board, {
          away: game.away,
          home: game.home,
          stories: game.stories,
          view,
          rail: game.rail,
          orders: game.orders,
          ball: "away",
          flip: false,
          onOrder: () => undefined,
        }),
      ),
    )}</div>`;
    const root = document.querySelector<HTMLElement>("[data-live-board]")!;
    const shown = attachCheckOff(root, { sport, grays: createGrays() }).items();
    expect(shown.length).toBeGreaterThan(100);
    const unknown = [
      ...new Set(shown.map((item) => item.key).filter((key) => !known.has(key) && !/^stat\|[^|]+\|career\||\|lead /.test(key) && key.split("|").length === 5)),
    ];
    expect(unknown).toEqual([]);
    // Everything on the side boards can be clicked.
    for (const cell of root.querySelectorAll(".pb-nums > div, .pb-leads > div")) {
      if (cell.querySelector("dd")?.textContent && !cell.querySelector("i")) expect(itemKey(cell as HTMLElement, sport), cell.textContent!).toBeTruthy();
    }
    // Nothing voice must leave alone has a name it listens for.
    for (const out of root.querySelectorAll("[data-check][data-item]")) expect(out.closest("[data-block=quarters], .pb-games-row, .pb-compare")).toBeNull();
  });

  it("no two items in a game share an id", () => {
    const keys = [...known, ...game.rail.map((story) => `story|${story.key}`)];
    const ids = keys.map(shortId);
    expect(new Set(ids).size).toBe(new Set(keys).size);
    for (const id of ids) expect(id).toMatch(ID);
  });
});

// The sports without a prep board yet draw number rows, or a generic tile (components/live/layouts/index.tsx).
describe.each([
  ["soccer", "ice_hockey", "cruz has 19 goals this season", "goals|total"],
  ["lacrosse", "ice_hockey", "cruz has 21 assists on the year", "ast|total"],
  ["water_polo", "ice_hockey", "cruz comes in with 19 goals", "goals|total"],
  ["softball", "baseball", "cruz is batting 300 this season", "bat.avg|rate"],
] as const)("number rows: %s", (sport, like, said, stat) => {
  const game = { ...heardGame(like), sport, layout: "a" as const, builtIn: "a" as const };
  it("an open tile's numbers are ones voice can gray, and saying one does", () => {
    const cruz = [...game.away.players, ...game.home.players].find((player) => player.last === "Cruz")!;
    const key = `stat|${cruz.id}|season|${stat}`;
    expect(itemsOf(game).map((item) => item.key)).toContain(key);
    expect(play(game, { said, gray: [] })).toContain(key);
    expect(play(game, { said: "cruz with 2 goals tonight and 3 hits", gray: [] })).toEqual([]);
  });
});
