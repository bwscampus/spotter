import { describe, expect, it } from "vitest";
import { scoreGrays, type Said } from "../e2e/grayCall";

// How a recorded call's grays are scored (e2e/voice.spec.ts).

const said: Said[] = [
  { line: "one", grays: ["A season pts", "A leads"] },
  { line: "two", grays: ["B season reb"] },
  { line: "three", grays: ["C season ast"] },
];

describe("scoring what a call grayed", () => {
  it("counts the lines that did it", () => {
    expect(scoreGrays(said, ["A leads the Wolves", "A season pts", "B season reb", "C season ast"])).toEqual({ caught: 3, total: 3, missed: [], wrong: [] });
  });
  it("names the lines that were missed", () => {
    expect(scoreGrays(said, ["A season pts", "C season ast"])).toEqual({ caught: 2, total: 3, missed: ["two"], wrong: [] });
  });
  it("anything nobody said is wrong", () => {
    expect(scoreGrays(said, ["A season pts", "A season reb"]).wrong).toEqual(["A season reb"]);
  });
  it("and so is the right one before its line", () => {
    expect(scoreGrays(said, ["C season ast", "A season pts", "B season reb"]).wrong).toEqual(["C season ast (too early)"]);
  });
});
