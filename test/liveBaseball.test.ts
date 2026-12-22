import { describe, expect, it } from "vitest";
import { baseballRoles, isPitcher } from "@/lib/live/baseball";

describe("baseball positions as typed in uploads", () => {
  it("reads codes, words, combos and nothing", () => {
    expect(baseballRoles("SS")).toEqual(["SS"]);
    expect(baseballRoles("Shortstop")).toEqual(["SS"]);
    expect(baseballRoles("Catcher")).toEqual(["C"]);
    expect(baseballRoles("First Base")).toEqual(["1B"]);
    expect(baseballRoles("Center Field")).toEqual(["CF"]);
    expect(baseballRoles("Designated Hitter")).toEqual(["DH"]);
    expect(baseballRoles("P/1B")).toEqual(["P", "1B"]);
    expect(baseballRoles("RHP, OF")).toEqual(["RHP", "OF"]);
    expect(baseballRoles("Right-handed pitcher")).toEqual(["RHP"]);
    expect(baseballRoles("Utility")).toEqual(["UT"]);
    expect(baseballRoles("")).toEqual([]);
  });

  it("knows who pitches", () => {
    for (const pos of ["P", "RHP", "LHP", "SP", "RP", "Pitcher", "SS/P", "1B, RHP", "Relief Pitcher"]) expect(isPitcher(pos), pos).toBe(true);
    for (const pos of ["", "C", "SS", "PH", "UT", "OF"]) expect(isPitcher(pos), pos).toBe(false);
  });
});
