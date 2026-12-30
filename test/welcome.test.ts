import { describe, expect, it } from "vitest";
import { newWelcomeLine, WELCOME_COUNT, firstName, nextWelcomeIndex, welcomeLine } from "@/lib/welcome";

describe("welcome lines", () => {
  it("uses the first name only, and a plain line without one", () => {
    expect(firstName("  Dana Reyes ")).toBe("Dana");
    expect(welcomeLine("Dana Reyes", 0)).toBe("Welcome back, Dana.");
    expect(welcomeLine(null, 3)).toBe("Welcome back.");
    expect(welcomeLine("", 3)).toBe("Welcome back.");
  });

  it("greets a new account plainly, with nothing said about boards it doesn't have (Jed, Dec 30)", () => {
    expect(newWelcomeLine("Dana Reyes")).toBe("Welcome, Dana.");
    expect(newWelcomeLine(null)).toBe("Welcome.");
  });

  it("never picks the line shown last time", () => {
    for (let last = 0; last < WELCOME_COUNT; last++) {
      for (const r of [0, 0.25, 0.5, 0.75, 0.999]) {
        const next = nextWelcomeIndex(last, r);
        expect(next).not.toBe(last);
        expect(next).toBeGreaterThanOrEqual(0);
        expect(next).toBeLessThan(WELCOME_COUNT);
      }
    }
  });
});
