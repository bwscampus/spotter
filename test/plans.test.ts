import { describe, expect, it } from "vitest";
import { CHARGING, FREE_GAMES, PRO_GAMES_A_MONTH, canStart, mayHideFooter, type PlanState } from "@/lib/plans";

// The plan rules (SPEC, Free vs. Pay-Per-Game vs. Pro), written now and switched off.

const free: PlanState = { plan: "free", freeForever: false, passes: 0, gamesStarted: 0, gamesThisMonth: 0 };

describe("canStart", () => {
  it("lets every start through while charging is off, which it is for version 1", () => {
    expect(CHARGING).toBe(false);
    expect(canStart({ ...free, gamesStarted: 99 })).toEqual({ ok: true, uses: "not_charging" });
  });

  it("with charging on: two free games, then a pass each", () => {
    expect(canStart({ ...free, gamesStarted: FREE_GAMES - 1 }, true)).toEqual({ ok: true, uses: "free" });
    expect(canStart({ ...free, gamesStarted: FREE_GAMES }, true)).toEqual({ ok: false, reason: "needs_pass" });
    expect(canStart({ ...free, gamesStarted: FREE_GAMES, passes: 1 }, true)).toEqual({ ok: true, uses: "pass" });
  });

  it("with charging on: Pro has 12 a month, then passes; free forever is always free", () => {
    const pro: PlanState = { ...free, plan: "pro", gamesStarted: 40 };
    expect(canStart({ ...pro, gamesThisMonth: PRO_GAMES_A_MONTH - 1 }, true)).toEqual({ ok: true, uses: "pro" });
    expect(canStart({ ...pro, gamesThisMonth: PRO_GAMES_A_MONTH }, true)).toEqual({ ok: false, reason: "needs_pass" });
    expect(canStart({ ...free, freeForever: true, gamesStarted: 500 }, true)).toEqual({ ok: true, uses: "free_forever" });
  });
});

describe("mayHideFooter", () => {
  it("is Pro and free forever only", () => {
    expect(mayHideFooter({ plan: "free", freeForever: false })).toBe(false);
    expect(mayHideFooter({ plan: "pro", freeForever: false })).toBe(true);
    expect(mayHideFooter({ plan: "free", freeForever: true })).toBe(true);
  });
});
