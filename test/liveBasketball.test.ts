import { describe, expect, it } from "vitest";
import { boxRows, sayIt } from "@/components/live/layouts/BoxBoard";
import { cardOpenArea, cardOpenRowCount, cardRows } from "@/components/live/layouts/CardGrid";

// The basketball boards' grid sums (layouts A and B): an open tile always fits
// in the rows the grid gives it, so nothing overlaps or spills.

/** Places `count` cards on a 5-column grid of `rows` rows with card `open` at its open area, the rest in order around it. */
function place(count: number, open: number, rows: number): boolean {
  const cells = Array.from({ length: rows }, () => Array<boolean>(5).fill(false));
  const [rowStart, colStart] = cardOpenArea(open, count)
    .split(" / ")
    .map((s) => Number(s) - 1);
  for (let r = rowStart; r < rowStart + 3; r++) {
    for (let c = colStart; c < colStart + 2; c++) {
      if (r >= rows || c >= 5) return false;
      cells[r][c] = true;
    }
  }
  const free = cells.flat().filter((taken) => !taken).length;
  return free >= count - 1;
}

describe("Box board rows", () => {
  it("pairs the boxes at rest and adds six full-width rows for the open one", () => {
    expect(boxRows(15)).toEqual({ rest: 8, open: 13 });
    expect(boxRows(14)).toEqual({ rest: 7, open: 13 });
    expect(boxRows(1)).toEqual({ rest: 1, open: 6 });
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
    expect(cardRows(5, 10).rest).toBe("repeat(1, minmax(0, 1.3fr)) repeat(2, minmax(0, 1fr))");
    expect(cardRows(3, 4).rest).toBe("repeat(1, minmax(0, 1.3fr)) repeat(1, minmax(0, 1fr))");
    expect(cardRows(0, 12).rest).toBe("repeat(3, minmax(0, 1fr))");
    expect(cardRows(5, 0).rest).toBe("repeat(1, minmax(0, 1.3fr))");
  });

  it("evens the rows out with a card open, never fewer than the open card's three", () => {
    expect(cardRows(5, 10).open).toBe("repeat(4, minmax(0, 1fr))");
    expect(cardOpenRowCount(1)).toBe(3);
    expect(cardOpenRowCount(20)).toBe(5);
  });

  it("fits every open card, wherever it sits, with room for the rest", () => {
    for (let count = 1; count <= 30; count++) {
      const rows = cardOpenRowCount(count);
      for (let open = 0; open < count; open++) expect(place(count, open, rows), `${count} cards, #${open} open`).toBe(true);
    }
  });

  it("opens a card where it rests when there's room", () => {
    expect(cardOpenArea(0, 15)).toBe("1 / 1 / span 3 / span 2");
    expect(cardOpenArea(7, 15)).toBe("2 / 3 / span 3 / span 2");
    // The last column and the last rows pull it left and up.
    expect(cardOpenArea(4, 15)).toBe("1 / 4 / span 3 / span 2");
    expect(cardOpenArea(14, 15)).toBe("2 / 4 / span 3 / span 2");
  });
});
