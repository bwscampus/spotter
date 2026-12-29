import { describe, expect, it } from "vitest";
import type { BoardTemplate } from "@/lib/live/template";
import { compose } from "@/lib/yourBoard/compose";
import { templateFacts } from "@/lib/yourBoard/fromSaved";

// Any saved board can be edited from itself, with no file (Jed, Dec 29).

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
