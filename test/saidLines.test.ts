import { describe, expect, it } from "vitest";
import { leaderKey, itemsOf } from "@/lib/live/said/items";
import { baseball } from "./said/baseball";
import { basketball } from "./said/basketball";
import { football } from "./said/football";
import { heardGame } from "./said/harness";
import { iceHockey } from "./said/iceHockey";
import { keyOf, score } from "./said/score";
import { volleyball } from "./said/volleyball";

// =============================================================================
// Gray out when said (Jed, Jan 1): spoken lines for every sport, half of them
// traps. Any wrong gray fails, and at least 85% of the lines that should gray
// something must gray all of it and nothing else.
// =============================================================================

describe.each([basketball, baseball, football, volleyball, iceHockey])("said out loud: $sport", (table) => {
  const { wrong, missed, rate, should } = score(table);
  it("has at least 40 lines, about half of them traps", () => {
    expect(table.lines.length).toBeGreaterThanOrEqual(40);
    expect(Math.abs(should / table.lines.length - 0.5)).toBeLessThan(0.1);
  });
  it("never grays the wrong thing", () => expect(wrong).toEqual([]));
  it("grays at least 85% of what was said", () => {
    expect(missed.length && rate < 0.85 ? missed : []).toEqual([]);
    if (process.env.SHOW_MISSED) expect(missed).toEqual([]);
  });
});

describe("what voice can gray", () => {
  it("names a leader on a side board the same as that player's own stat", () => {
    const game = heardGame("basketball");
    const key = leaderKey(game.away, "basketball", "Points", "Bell 16.9");
    expect(key).toBe(keyOf("w-3 Season PTS", game));
    expect(itemsOf(game).some((item) => item.key === key)).toBe(true);
  });
  it("leaves a line with two leaders to clicks", () => {
    const game = heardGame("volleyball");
    expect(leaderKey(game.home, "volleyball", "Kills", "Marquez, Imai 11.3")).toBe("team|home|lead kills");
  });
});
