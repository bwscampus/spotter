import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { mentionsIn, nameKey, scoreCall, type BoardEvent } from "../e2e/practiceCall";
import data from "@/lib/practice/basketball.json";

// The practice-call scorer (e2e/practiceCall.ts): what the voice e2e reports
// per recording, checked here without a browser.

const roster = data.teams.flatMap((team) => team.players.map((p) => ({ first: p.first_name, last: p.last_name })));
const open = (player: string): BoardEvent => ({ kind: "open", player });
const close = (player: string): BoardEvent => ({ kind: "close", player });

describe("mentionsIn", () => {
  it("lists every name the practice call says, telling the two Carters apart", () => {
    const mentions = mentionsIn(readFileSync("e2e/fixtures/basketball-call.txt", "utf8"), roster);
    expect(mentions.length).toBe(60);
    expect(mentions.slice(0, 3)).toEqual(["Bao Nguyen", "Tyson Hargrove", "Siosaia Tuipulotu"]);
    expect(mentions).toContain("Isaiah Carter");
    expect(mentions).toContain("Darius Carter");
    expect(mentions.filter((m) => m.endsWith("Carter")).length).toBe(5);
  });

  it("refuses a shared last name said alone: the score would be a guess", () => {
    expect(() => mentionsIn("bucket, Carter!", roster)).toThrow(/without a first name/);
  });

  it("reads names before an apostrophe: Pruitt's", () => {
    expect(mentionsIn("That's Pruitt's third.", roster)).toEqual([nameKey({ first: "Jaylen", last: "Pruitt" })]);
  });
});

describe("scoreCall", () => {
  const said = ["A", "B", "A", "C"];

  it("catches every name that opened, and one already open", () => {
    expect(scoreCall(said, [open("A"), open("B"), open("C")])).toEqual({ total: 4, caught: 4, missed: [], wrong: [] });
  });

  it("misses a name that never opened", () => {
    expect(scoreCall(said, [open("A"), open("C")])).toMatchObject({ caught: 3, missed: ["B"], wrong: [] });
  });

  it("gives a name said again the benefit of the doubt when its tile was open at any point around it", () => {
    // Without timing, A's close can't be placed before or after the second "A".
    expect(scoreCall(said, [open("A"), close("A"), open("C")])).toMatchObject({ caught: 3, missed: ["B"] });
    expect(scoreCall(["A", "B", "C", "A"], [open("A"), close("A"), open("B"), open("C")])).toMatchObject({ caught: 3, missed: ["A"] });
  });

  it("catches a name said twice in a row with one opening", () => {
    // The opening lines up with the second "A"; it was still the tile both were said into.
    expect(scoreCall(["A", "A", "B"], [open("A"), open("B")])).toMatchObject({ caught: 3, missed: [] });
    // A different player opening next doesn't count for A.
    expect(scoreCall(["A", "B"], [open("B")])).toMatchObject({ caught: 1, missed: ["A"] });
  });

  it("counts a tile for someone not said as wrong, brief ones too", () => {
    expect(scoreCall(said, [open("A"), open("Z"), close("Z"), open("B"), open("C")])).toMatchObject({ caught: 4, wrong: ["Z"] });
  });

  it("doesn't count one name shown twice (an interim, then the final) as wrong", () => {
    expect(scoreCall(["A", "B"], [open("A"), close("A"), open("A"), open("B")])).toMatchObject({ caught: 2, wrong: [] });
  });

  it("doesn't call a right tile wrong when two line-ups are as long: the crowd call's Blankenship (Jan 1)", () => {
    // Pruitt's tile closed and opened again for one "Pruitt", then "Bucket, Blankenship!". Two Pruitts said later fit his two
    // openings as well, which left Blankenship's own opening with nobody saying him.
    const call = ["Pruitt", "Blankenship", "Nguyen", "Pruitt", "Pruitt", "Hargrove"];
    const board = [open("Pruitt"), close("Pruitt"), open("Pruitt"), open("Blankenship"), open("Hargrove")];
    expect(scoreCall(call, board).wrong).toEqual([]);
    // Opened before anybody said him, with his real tile to come, he's still wrong.
    expect(scoreCall(call, [open("Blankenship"), close("Blankenship"), ...board]).wrong).toEqual(["Blankenship"]);
  });

  it("still counts a tile opened early when another line-up as long would pair it", () => {
    const board = [open("Echeverria"), close("Echeverria"), open("Thao"), open("Echeverria")];
    expect(scoreCall(["Thao", "Echeverria", "Thao"], board).wrong).toEqual(["Echeverria"]);
  });

  it("counts both namesakes opening for one as one wrong", () => {
    expect(scoreCall(["Isaiah Carter"], [open("Isaiah Carter"), open("Darius Carter")])).toMatchObject({ caught: 1, wrong: ["Darius Carter"] });
  });
});
