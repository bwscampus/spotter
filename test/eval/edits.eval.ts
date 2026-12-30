import { expect, it } from "vitest";
import { createOpenRouterClient } from "@/lib/ai/openrouter";
import { editBoard } from "@/lib/upload/boardEdit";
import { compose, PART, type BoardFacts, type Part } from "@/lib/yourBoard/compose";
import { blocksOf, type Block, type BoardLayout } from "@/lib/yourBoard/layout";

// =============================================================================
// Changes asked for in an announcer's own words, made by the real AI (Jed, Dec
// 29: "Edit board doesn't really work and it needs to"). It spends OpenRouter
// money:
//
//   npm run eval:edits
// =============================================================================

const part = (has: Part["has"], row: number, more: Partial<Part> = {}): Part => ({ ...PART, has, row, ...more });
const players = (row: number, col: number, who: string, shown: number, across: number, more: Partial<Part> = {}) =>
  part("players", row, { col, title: who, who: [who], shown, across, ...more });

/** The board Jed was shown with: stacked, boxes either side of the bench's lines, everything else down the right. */
const FACTS: BoardFacts = {
  sport: "basketball",
  teams: "stacked",
  shared: [],
  bar: ["record", "league", "coach"],
  parts: [players(0, 0, "START", 2, 1), players(0, 1, "BENCH", 10, 1, { shape: "line", width: 1.2 }), players(0, 2, "START", 3, 1), part("next", 1)],
  player: { shape: "box", form: "strip", stats: ["PPG", "RPG", "APG", "FG%", "3P%", "FT%"], bio: ["position", "year", "height"], notes: 2 },
  look: { number: "block", name: "condensed" },
};
const BOARD = compose(FACTS)!;

const all = (layout: BoardLayout) => blocksOf(layout.page);
const at = (layout: BoardLayout, find: (b: Block) => boolean) => all(layout).findIndex(find);
const team = (of: "a" | "b") => (b: Block) => b.is === "team" && b.of === of;
const shows = (layout: BoardLayout) => all(layout).flatMap((b) => (b.is === "facts" ? b.shows : []));
const groups = (layout: BoardLayout) => all(layout).flatMap((b) => (b.is === "players" ? [b] : []));

type Case = { name: string; asked: { box?: (b: Block) => boolean; text: string }[]; check: (layout: BoardLayout, notDone: string[]) => void };
const CASES: Case[] = [
  {
    name: "the board Jed asked for",
    asked: [
      { text: "Home team above the away team" },
      { text: "Matchup in the bottom right" },
      { text: "Show the next two games" },
      { text: "Get rid of the coaches thing in the right column, it's already at the top" },
    ],
    check: (made, notDone) => {
      expect(at(made, team("b"))).toBeLessThan(at(made, team("a")));
      expect(all(made).at(-1)?.is).toBe("matchup");
      expect(shows(made).filter((f) => f === "upcoming")).toHaveLength(2);
      for (const gone of ["next", "coach", "staff", "rest"]) expect(shows(made)).not.toContain(gone);
      expect(all(made).filter((b) => b.is === "stories")).toHaveLength(2);
      expect(notDone).toEqual([]);
    },
  },
  {
    name: "a player's stats",
    asked: [{ box: (b) => b.is === "players", text: "Only show points, rebounds and assists, points first" }],
    check: (made) => {
      for (const group of groups(made)) expect(group.face.stats).toEqual(["PPG", "RPG", "APG"]);
    },
  },
  {
    name: "the look",
    asked: [{ text: "Rounded corners and thicker lines" }],
    check: (made) => expect(made.look).toMatchObject({ corners: "round", lines: "heavy" }),
  },
  {
    name: "a wider box",
    asked: [{ box: (b) => b.is === "stories", text: "Make this wider" }],
    check: (made) => {
      expect(JSON.stringify(made.page)).not.toBe(JSON.stringify(BOARD.page));
      expect(all(made).filter((b) => b.is === "players")).toEqual(all(BOARD).filter((b) => b.is === "players"));
    },
  },
  {
    name: "two kinds taken off",
    asked: [{ text: "Take off the score by periods and the last game" }],
    check: (made) => {
      for (const gone of ["quarters", "last", "rest"]) expect(shows(made)).not.toContain(gone);
      expect(shows(made)).toContain("stats");
    },
  },
  {
    name: "this box",
    asked: [{ box: (b) => b.is === "matchup", text: "Don't need this" }],
    check: (made) => {
      expect(at(made, (b) => b.is === "matchup")).toBe(-1);
      expect(all(made)).toHaveLength(all(BOARD).length - 1);
    },
  },
  {
    name: "side by side",
    asked: [{ text: "Put the two teams next to each other" }],
    check: (made, notDone) => {
      expect(JSON.stringify(made.page)).not.toBe(JSON.stringify(BOARD.page));
      expect(notDone).toEqual([]);
    },
  },
  {
    name: "what can't be done",
    asked: [{ text: "Make the home team purple and play the fight song" }],
    check: (made, notDone) => {
      expect(made).toEqual(BOARD);
      expect(notDone.length).toBeGreaterThan(0);
    },
  },
];

it.concurrent.each(CASES)("$name", { timeout: 120_000 }, async ({ name, asked, check }) => {
  const changes = asked.map(({ box, text }) => ({ box: box ? at(BOARD, box) + 1 : null, about: null, text }));
  const { result, totals } = await editBoard({ layout: BOARD, changes, bytes: null }, { client: createOpenRouterClient(process.env.OPENROUTER_API_KEY!) });
  process.stdout.write(`${name}: ${result.ok ? "ok" : result.code} $${totals.costUsd.toFixed(4)} ${result.ok ? result.notDone.join(" | ") : ""}\n`);
  if (!result.ok) throw new Error(result.code);
  check(result.layout, result.notDone);
});
