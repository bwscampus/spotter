import { describe, expect, it } from "vitest";
import { applyAnswer } from "@/lib/upload/boardEdit";
import { compose } from "@/lib/yourBoard/compose";
import { addable, adding, canRemove, cleanOps, edit, outline, steps, type Op } from "@/lib/yourBoard/edit";
import { blocksOf, cleanLayout, type Block, type BoardLayout } from "@/lib/yourBoard/layout";
import { ALL_PRESETS } from "@/lib/yourBoard/presets";

// Changing a board one box at a time (Jed, Dec 29: "Edit board doesn't really
// work and it needs to"): what's asked for happens, nothing else moves, and
// nobody on the roster is ever lost.

const boards = ALL_PRESETS.map(({ id, facts }) => [id, compose(facts)!] as const);
const blocks = (layout: BoardLayout) => blocksOf(layout.page);
const said = (list: readonly Block[]) => list.map((block) => JSON.stringify(block)).sort();
const numberOf = (layout: BoardLayout, find: (block: Block) => boolean) => blocks(layout).findIndex(find) + 1;
/** The layout with nothing done to it but being opened. */
const opened = (layout: BoardLayout) => edit(layout, []).layout;

/** Home storylines and matchup left, away's right, as an upload of a stacked board makes it. */
const STACKED = cleanLayout({
  v: 2,
  sport: "basketball",
  look: {},
  page: {
    size: 1,
    cols: [
      {
        size: 0.3,
        rows: [
          { size: 1, block: { is: "stories", of: "a", title: null } },
          { size: 1, block: { is: "matchup", title: null } },
        ],
      },
      {
        size: 1,
        rows: (["a", "b"] as const).map((of) => ({
          size: 1,
          rows: [
            { size: 1, block: { is: "team", of, shows: ["record", "coach"] } },
            { size: 1, block: { is: "players", of, who: ["ALL"], top: 12, across: 3, title: null, order: "start", flow: "across", spots: null, face: {} } },
            { size: 1, block: { is: "facts", of, shows: ["next"], as: "line" } },
          ],
        })),
      },
      {
        size: 0.3,
        rows: [
          { size: 1, block: { is: "stories", of: "b", title: null } },
          { size: 1, block: { is: "facts", of: "both", shows: ["rest"], as: "cards" } },
        ],
      },
    ],
  },
})!;

describe("changing a board", () => {
  it.each(boards)("%s: opened and saved again, it's the same boxes in the same places", (_, layout) => {
    const same = opened(layout);
    expect(blocks(same)).toHaveLength(blocks(layout).length);
    expect(cleanLayout(JSON.parse(JSON.stringify(same)))).toEqual(same);
    expect(opened(same)).toEqual(same);
    expect(outline(layout).match(/BOX \d+/g)).toHaveLength(blocks(layout).length);
  });

  it.each(boards)("%s: every step a box offers moves it and loses nothing", (_, layout) => {
    const base = opened(layout);
    blocks(base).forEach((block, i) => {
      for (const op of Object.values(steps(base, i + 1))) {
        const { layout: next, moved, refused } = edit(base, [op]);
        expect(refused).toEqual([]);
        expect(next.page).not.toEqual(base.page);
        expect(said(blocks(next))).toEqual(said(blocks(base)));
        expect(blocks(next)[moved(i + 1)! - 1]).toEqual(block);
      }
    });
  });

  it.each(boards)("%s: a removed box is gone, stays gone when it's saved, and its team keeps its players", (_, layout) => {
    const base = opened(layout);
    blocks(base).forEach((block, i) => {
      const { layout: next, moved } = edit(base, [{ do: "remove", box: i + 1, only: [] }]);
      if (!canRemove(base, i + 1)) return expect(next).toEqual(base);
      expect(moved(i + 1)).toBeNull();
      expect(blocks(next).length).toBeLessThan(blocks(base).length);
      expect(cleanLayout(JSON.parse(JSON.stringify(next)))).toEqual(next);
      for (const of of ["a", "b"] as const) {
        expect(blocks(next).some((b) => b.is === "players" && b.of === of)).toBe(true);
        expect(blocks(next).some((b) => b.is === "team" && b.of === of)).toBe(true);
      }
      expect(["team", "bench"]).not.toContain(block.is);
    });
  });

  it("makes the board Jed asked for", () => {
    const at = (find: (block: Block) => boolean) => numberOf(STACKED, find);
    const ops: Op[] = [
      { do: "move", box: at((b) => b.is === "matchup"), to: at((b) => b.is === "facts" && b.of === "both"), where: "below" },
      { do: "remove", box: at((b) => b.is === "facts" && b.of === "both"), only: [] },
      { do: "set", box: at((b) => b.is === "facts" && b.of === "a"), setting: "shows", values: ["upcoming"] },
      { do: "teams", how: "swap" },
    ];
    const { layout, refused } = edit(STACKED, ops);
    expect(refused).toEqual([]);
    expect(blocks(layout).map((b) => `${b.is}${"of" in b ? ` ${b.of}` : ""}${b.is === "facts" ? ` ${b.shows}` : ""}`)).toEqual([
      "stories b",
      "team b",
      "players b",
      "facts b upcoming",
      "bench b",
      "team a",
      "players a",
      "facts a upcoming",
      "bench a",
      "stories a",
      "matchup",
    ]);
    expect(cleanLayout(JSON.parse(JSON.stringify(layout)))).toEqual(layout);
  });

  it("takes one kind out of the box of everything else, and leaves the rest of it", () => {
    const box = numberOf(STACKED, (b) => b.is === "facts" && b.of === "both");
    const { layout } = edit(STACKED, [{ do: "remove", box, only: ["quarters"] }]);
    const left = blocks(layout)[box - 1];
    expect(left).toMatchObject({ is: "facts" });
    expect(left.is === "facts" && left.shows).not.toContain("quarters");
    expect(left.is === "facts" && left.shows).not.toContain("rest");
    expect(left.is === "facts" && left.shows).toContain("stats");
  });

  it("changes both teams' boxes, and says what it can't do", () => {
    const players = numberOf(STACKED, (b) => b.is === "players");
    const { layout, refused } = edit(STACKED, [
      { do: "set", box: players, setting: "across", values: ["2"] },
      { do: "set", box: 0, setting: "stats", values: ["PPG", "RPG"] },
      { do: "set", box: 0, setting: "number", values: ["sparkly"] },
      { do: "move", box: 99, to: 1, where: "above" },
      { do: "remove", box: players, only: [] },
    ]);
    expect(refused).toEqual([2, 3, 4]);
    const both = blocks(layout).filter((b) => b.is === "players");
    expect(both).toHaveLength(2);
    for (const b of both) expect(b).toMatchObject({ across: 2, face: { stats: ["PPG", "RPG"] } });
  });

  it("makes a box wider or taller, and says so when it has the whole width", () => {
    const { layout } = edit(STACKED, [{ do: "size", box: 1, way: "wider", times: 1.5 }]);
    expect("cols" in layout.page && layout.page.cols.map((c) => c.size)).toEqual([0.45, 1, 0.3]);
    const wide = boards.find(([, b]) => "rows" in b.page && "block" in b.page.rows[0])?.[1];
    if (wide) expect(edit(wide, [{ do: "size", box: 1, way: "wider", times: 2 }]).refused).toEqual([0]);
  });

  it("changes every player's box alike when one is pointed at, and leaves a group with its own stats alone", () => {
    const football = boards.find(([id]) => id === "fb1")![1];
    const groups = (layout: BoardLayout) => blocks(layout).flatMap((b) => (b.is === "players" ? [[b.title, b.face.stats, b.face.notes] as const] : []));
    const box = numberOf(football, (b) => b.is === "players" && b.title === "Linebackers");
    const steps = [
      { change: 1, do: "set", box, setting: "stats", values: ["TKL"] },
      { change: 2, do: "set", box, setting: "notes", values: ["1"] },
    ];
    const { layout } = applyAnswer({ layout: football, changes: [1, 2].map(() => ({ box, about: null, text: "x" })) }, { steps });
    for (const [title, stats, notes] of groups(layout)) {
      if (title === "Linebackers" || title === "Defensive line") expect(stats).toEqual(["TKL"]);
      if (title === "Quarterbacks") expect(stats).toEqual(["C-A", "YDS", "TD", "INT"]);
      expect(notes).toBe(1);
    }
  });

  it.each(boards)("%s: every box it doesn't have can be added, once, and taken off again", (_, layout) => {
    for (const what of addable(layout)) {
      const { layout: next, refused } = edit(layout, adding(layout, what));
      expect(refused, what).toEqual([]);
      expect(addable(next), what).not.toContain(what);
      if (what === "upcoming") expect(blocks(next).some((b) => b.is === "facts" && b.shows.includes("next"))).toBe(false);
    }
  });

  it("reads only real steps out of an answer", () => {
    expect(cleanOps([{ do: "move", box: 1, to: 2, where: "none" }, { do: "erase" }, null, { do: "teams", how: "swap" }])).toEqual([
      { do: "teams", how: "swap" },
    ]);
  });

  it("never passes over a change that led nowhere", () => {
    const changes = [
      { box: null, about: null, text: "Home on top" },
      { box: null, about: null, text: "Make it sing" },
      { box: null, about: null, text: "Purple teams" },
    ];
    const { layout, notDone } = applyAnswer(
      { layout: STACKED, changes },
      { steps: [{ change: 1, do: "teams", how: "swap" }], not_done: [{ change: 3, why: "Colors come from the team." }] },
    );
    expect(layout).not.toEqual(STACKED);
    expect(notDone).toEqual([expect.stringContaining("Make it sing"), "Colors come from the team."]);
    const nothing = applyAnswer({ layout: STACKED, changes: changes.slice(0, 1) }, { steps: [{ change: 1, do: "move", box: 50, to: 1, where: "above" }] });
    expect(nothing.layout).toBe(STACKED);
    expect(nothing.notDone).toHaveLength(1);
  });
});

describe("only what was asked for", () => {
  const plain = boards.find(([, layout]) => !layout.only)![1];

  it("the boxes in empty spots stay through a swap, and go when a box is taken off", () => {
    const swapped = edit(plain, [{ do: "teams", how: "swap" }]).layout;
    expect(swapped).toMatchObject({ only: true, spares: true });
    expect(edit(cleanLayout(JSON.parse(JSON.stringify(swapped)))!, []).layout.spares).toBe(true);
    const box = blocks(plain).findIndex((_, i) => canRemove(plain, i + 1)) + 1;
    expect(edit(plain, [{ do: "remove", box, only: [] }]).layout.spares).toBeUndefined();
  });

  it("part of a box it has no name for is said as not done, never the whole box taken off", () => {
    expect(cleanOps([{ do: "remove", box: 1, values: ["parking"] }])).toEqual([]);
    expect(cleanOps([{ do: "remove", box: 1, values: [] }])).toEqual([{ do: "remove", box: 1, only: [] }]);
  });
});
