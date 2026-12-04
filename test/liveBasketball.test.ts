import { describe, expect, it } from "vitest";
import { boxRows, sayIt } from "@/components/live/layouts/BoxBoard";
import { cardRows } from "@/components/live/layouts/CardGrid";

// The basketball boards' grid sums at rest (layouts A and B). With tiles open
// the grids place them by themselves (auto rows, dense flow); the e2e and the
// styleguide checks cover that up to three open.

describe("Box board rows", () => {
  it("pairs the boxes at rest", () => {
    expect(boxRows(15)).toBe(8);
    expect(boxRows(14)).toBe(7);
    expect(boxRows(1)).toBe(1);
  });
});

describe("sayIt", () => {
  it("shows the whole respelling when it fits, else its last word", () => {
    expect(sayIt(null)).toBeNull();
    expect(sayIt("TOO-ee-puh-loh-TOO")).toBe("TOO-ee-puh-loh-TOO");
    expect(sayIt("ah-DAY-oh-lah oh-YEH-lah-ran")).toBe("oh-YEH-lah-ran");
  });
});

describe("Card grid rows", () => {
  it("gives the starters taller rows over the bench's at rest", () => {
    expect(cardRows(5, 10)).toBe("repeat(1, minmax(0, 1.3fr)) repeat(2, minmax(0, 1fr))");
    expect(cardRows(3, 4)).toBe("repeat(1, minmax(0, 1.3fr)) repeat(1, minmax(0, 1fr))");
    expect(cardRows(0, 12)).toBe("repeat(3, minmax(0, 1fr))");
    expect(cardRows(5, 0)).toBe("repeat(1, minmax(0, 1.3fr))");
  });
});
