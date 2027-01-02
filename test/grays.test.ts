// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from "vitest";
import { createGrays } from "@/lib/live/said/grays";
import { readGrays, writeGrays } from "@/lib/live/checkedStore";
import { readGraySwitch, writeGraySwitch } from "@/lib/live/graySwitch";

// One list for clicks and voice (Jed, Jan 1): what is gray, who made it gray, and what was clicked back.

const [A, B, C] = ["aaaaaaaaaaa", "bbbbbbbbbbb", "ccccccccccc"];
const on = { on: true, now: 0 };

describe("what is gray on this board", () => {
  it("is what was clicked and what was said, in one list", () => {
    const grays = createGrays();
    grays.click(A, 0);
    grays.said([B], on);
    expect([...grays.ids()].sort()).toEqual([A, B]);
    grays.click(B, 0);
    grays.click(A, 0);
    expect(grays.ids()).toEqual([]);
  });

  it("only what was said goes to the booth, never a click", () => {
    const grays = createGrays();
    grays.click(A, 0);
    grays.said([B], on);
    expect(grays.toSend()).toEqual([B]);
    // Said after it was clicked: it was said all the same.
    grays.said([A], on);
    expect(grays.toSend().sort()).toEqual([A, B]);
  });

  it("a click that brings something back stays on this board: a partner who joins still gets what was said", () => {
    const grays = createGrays();
    grays.said([A], on);
    grays.click(A, 0);
    expect(grays.ids()).toEqual([]);
    expect(grays.toSend()).toEqual([A]);
  });

  it("something clicked back stays back through catch-up, and goes gray again when it's said again", () => {
    const grays = createGrays();
    grays.partner([A], { on: true, past: false, now: 0 });
    grays.click(A, 1_000);
    grays.partner([A], { on: true, past: true, now: 60_000 });
    expect(grays.ids()).toEqual([]);
    grays.said([A], { on: true, now: 70_000 });
    expect(grays.ids()).toEqual([A]);
  });

  it("the partner's laptop finishing the same words just after the click doesn't undo it", () => {
    const grays = createGrays();
    grays.said([A], on);
    grays.click(A, 10_000);
    grays.partner([A], { on: true, past: false, now: 12_000 });
    expect(grays.ids()).toEqual([]);
    grays.partner([A], { on: true, past: false, now: 30_000 });
    expect(grays.ids()).toEqual([A]);
  });

  it("switched off: nothing said goes gray here, what's gray stays, clicks work, and the partner is still told", () => {
    const grays = createGrays();
    grays.said([A], on);
    expect(grays.said([B], { on: false, now: 0 })).toBe(false);
    grays.partner([C], { on: false, past: false, now: 0 });
    expect(grays.ids()).toEqual([A]);
    expect(grays.toSend().sort()).toEqual([A, B, C]);
    // Switched back on: what was said meanwhile doesn't come in with a reconnect's catch-up.
    grays.partner([B, C], { on: true, past: true, now: 0 });
    expect(grays.ids()).toEqual([A]);
    grays.click(C, 0);
    expect([...grays.ids()].sort()).toEqual([A, C]);
  });

  it("is the same after a reload", () => {
    const grays = createGrays();
    grays.click(A, 0);
    grays.said([B, C], on);
    grays.click(C, 0);
    const again = createGrays(grays.saved());
    expect([...again.ids()].sort()).toEqual([A, B]);
    expect(again.toSend().sort()).toEqual([B, C]);
    again.partner([C], { on: true, past: true, now: 0 });
    expect([...again.ids()].sort()).toEqual([A, B]);
  });
});

describe("what is kept in this browser", () => {
  beforeEach(() => localStorage.clear());
  const saved = (click: string[]) => ({ click, voice: [], off: [], back: [] });

  it("is kept per game, for the last three", () => {
    for (const [i, game] of ["a", "b", "c", "d"].entries()) writeGrays(game, saved([A]), 1000 + i);
    expect(readGrays("a")).toBeNull();
    expect(readGrays("d")).toEqual(saved([A]));
    writeGrays("d", saved([]));
    expect(readGrays("d")).toBeNull();
  });
  it("drops what isn't an id: an older list kept the words themselves", () => {
    localStorage.setItem("statcast.checked", JSON.stringify({ g: { at: 1, keys: ["story||Bell leads"] }, h: { at: 2, click: ["story||x", A], voice: "no" } }));
    expect(readGrays("g")).toBeNull();
    expect(readGrays("h")).toEqual(saved([A]));
    // The words a list from before Jan 1 kept go too, at the next write (the privacy page: short codes only).
    writeGrays("h", saved([A]), 3);
    expect(localStorage.getItem("statcast.checked")).not.toContain("Bell");
  });
  it("survives a full or blocked store", () => {
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("full");
    });
    expect(() => writeGrays("g", saved([A]))).not.toThrow();
    expect(() => writeGraySwitch(false)).not.toThrow();
    vi.restoreAllMocks();
  });
  it("the switch is on until it's turned off, and this laptop remembers", () => {
    expect(readGraySwitch()).toBe(true);
    writeGraySwitch(false);
    expect(readGraySwitch()).toBe(false);
    writeGraySwitch(true);
    expect(readGraySwitch()).toBe(true);
  });
});
