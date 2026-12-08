import { describe, expect, it } from "vitest";
import { playerStats } from "@/lib/live/board";
import { isScoringStat, scoringBefore } from "@/lib/live/scoringWords";

// Scoring words (Jed, Dec 3): a scoring word just before a name opens the tile
// with that sport's scoring stats first. Words as Deepgram sends them:
// numerals on, no punctuation.

/** Is there a scoring word before `name` in `said`? */
const before = (said: string, name: string, sport: string) => {
  const words = said.split(" ");
  return scoringBefore(words, words.lastIndexOf(name), sport);
};

describe("scoringBefore", () => {
  it("hears each sport's words, and only its own", () => {
    expect(before("bucket pruitt", "pruitt", "basketball")).toBe(true);
    expect(before("and one carter", "carter", "basketball")).toBe(true);
    expect(before("free throw good for feld", "feld", "basketball")).toBe(false); // Too far back.
    expect(before("touchdown haugen", "haugen", "football")).toBe(true);
    expect(before("field goal sandoval", "sandoval", "football")).toBe(true);
    expect(before("kill ostrowski", "ostrowski", "volleyball")).toBe(true);
    expect(before("home run vance", "vance", "baseball")).toBe(true);
    expect(before("homer by vance", "vance", "baseball")).toBe(true);
    expect(before("goal lindqvist", "lindqvist", "ice_hockey")).toBe(true);
    expect(before("touchdown haugen", "haugen", "basketball")).toBe(false);
    expect(before("bucket pruitt", "pruitt", "football")).toBe(false);
  });

  it("reaches past a first name: 'three Isaiah Carter'", () => {
    expect(before("3 isaiah carter", "carter", "basketball")).toBe(true);
    expect(before("layup isaiah carter", "carter", "basketball")).toBe(true);
  });

  it("doesn't take a number or a score for a three-pointer", () => {
    expect(before("number 3 carter", "carter", "basketball")).toBe(false);
    expect(before("tied at 3 carter", "carter", "basketball")).toBe(false);
    expect(before("23 3 carter", "carter", "basketball")).toBe(false);
    expect(before("nguyen for 3 carter", "carter", "basketball")).toBe(false);
    expect(before("nguyen hits 3 carter", "carter", "basketball")).toBe(true);
  });

  it("needs a name after the word, and a sport it knows", () => {
    expect(scoringBefore(["bucket"], 0, "basketball")).toBe(false);
    expect(before("bucket pruitt", "pruitt", "soccer")).toBe(false);
  });
});

describe("scoring stats", () => {
  it("marks each sport's scoring stats", () => {
    expect(isScoringStat("basketball", "PPG")).toBe(true);
    expect(isScoringStat("basketball", "3P%")).toBe(true);
    expect(isScoringStat("basketball", "REB")).toBe(false);
    expect(isScoringStat("football", "Rush TD")).toBe(true);
    expect(isScoringStat("football", "YDS")).toBe(true);
    expect(isScoringStat("football", "TKL")).toBe(false);
    expect(isScoringStat("volleyball", "Kills")).toBe(true);
    expect(isScoringStat("baseball", "AVG")).toBe(true);
    expect(isScoringStat("ice_hockey", "G")).toBe(true);
    expect(isScoringStat("ice_hockey", "PIM")).toBe(false);
  });

  it("marks them on a player's cells, and brings any past the six along for a scoring open", () => {
    const { lead, more } = playerStats(
      ["PPG 19.0, REB 4.3, AST 4.8, STL 2.3, FG% 48, 3P% 40, FT% 86, MIN 29.0", "Shooting: FGM 120, FGA 250, 3PM 40, BLK 3"],
      "basketball",
    );
    expect(lead.find((s) => s.label === "PPG")?.scoring).toBe(true);
    expect(lead.find((s) => s.label === "REB")?.scoring).toBeUndefined();
    expect(more.filter((s) => s.extra).every((s) => s.scoring)).toBe(true);
    expect(more.some((s) => s.extra)).toBe(true);
  });

  it("shows hockey goals (G is goals there, games elsewhere)", () => {
    expect(playerStats(["G 12, A 9, PTS 21"], "ice_hockey").lead.map((s) => s.label)).toEqual(["G", "A", "PTS"]);
    expect(playerStats(["G 12, PTS 21"], "basketball").lead.map((s) => s.label)).toEqual(["PTS"]);
  });
});
