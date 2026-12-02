import { describe, expect, it } from "vitest";
import { callRateFromLines } from "@/lib/callRate";

// Made-up lines in the shape the upload saves them (lib/firstTeam.ts statLine).
describe("callRateFromLines", () => {
  it("adds a football player's carries and catches, over games played", () => {
    expect(callRateFromLines("football", ["GP 10", "Rushing: ATT 88, YDS 455, TD 6", "Receiving: REC 12, YDS 140"])).toBe(10);
  });

  it("reads a completions-attempts column as the attempts, and a thousands comma as one number", () => {
    expect(callRateFromLines("football", ["Passing: C-A 88-140, YDS 1,412, TD 14"])).toBe(140);
  });

  it("takes per-game columns as they are", () => {
    expect(callRateFromLines("basketball", ["RPG 6.1, APG 3.4"])).toBe(9.5);
  });

  it("falls back to points for a basketball sheet with nothing else", () => {
    expect(callRateFromLines("basketball", ["GP 10, PTS 180"])).toBe(9);
    expect(callRateFromLines("basketball", ["PPG 18.2"])).toBe(9.1);
    // PTS and PPG together are one number said twice.
    expect(callRateFromLines("basketball", ["GP 10, PTS 180, PPG 18"])).toBe(9);
  });

  it("reads hockey's G as goals, not games", () => {
    expect(callRateFromLines("ice_hockey", ["GP 10, G 5, A 5, SOG 40"])).toBe(5);
  });

  it("is 0 without stats, or for a sport it doesn't know", () => {
    expect(callRateFromLines("football", [])).toBe(0);
    expect(callRateFromLines("other", ["PTS 20"])).toBe(0);
    expect(callRateFromLines("football", ["Kicking: LNG 52"])).toBe(0);
  });

  it("ranks a starter above a backup", () => {
    const starter = callRateFromLines("basketball", ["GP 20, FGA 240, REB 120, AST 60"]);
    const backup = callRateFromLines("basketball", ["GP 20, FGA 30, REB 15"]);
    expect(starter).toBeGreaterThan(backup * 2);
  });
});
