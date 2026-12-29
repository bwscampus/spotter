import { describe, expect, it } from "vitest";
import type { BoardTemplate } from "@/lib/live/template";
import { compose, STORY_SIZES } from "@/lib/yourBoard/compose";
import { layoutFacts, templateFacts } from "@/lib/yourBoard/fromSaved";
import { ALL_PRESETS } from "@/lib/yourBoard/presets";

// Any saved board can be edited from itself, with no file (Jed, Dec 29).

describe("layoutFacts", () => {
  const boards = ALL_PRESETS.flatMap(({ name, facts }) => STORY_SIZES.map((storySize) => ({ name: `${name}, ${storySize}`, facts: { ...facts, storySize } })));
  it.each(boards)("$name: the facts worked out from the board draw the same board", ({ facts }) => {
    const layout = compose(facts)!;
    expect(compose(layoutFacts(layout)!)).toEqual(layout);
  });
});

describe("templateFacts", () => {
  const base: BoardTemplate = {
    sport: "basketball",
    stats: ["PPG", "RPG"],
    columns: 3,
    order: "number",
    units: false,
    notes: "small",
    lines: "heavy",
    corners: "round",
    type: "condensed",
    density: "tight",
  };
  it.each(["basketball", "football", "baseball", "volleyball", "ice_hockey"])("%s: an older board gives a board that draws", (sport) => {
    const facts = templateFacts({ ...base, sport })!;
    expect(compose(facts)).not.toBeNull();
    expect(facts.parts[0]).toMatchObject({ across: 3, byNumber: true, stats: ["PPG", "RPG"] });
    expect(facts.look).toMatchObject({ lines: "heavy", corners: "round", name: "condensed" });
  });
});
