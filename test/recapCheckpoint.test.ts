// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from "vitest";
import { clearCheckpoint, readCheckpoint, writeCheckpoint } from "@/lib/recap/checkpoint";
import type { TallySnapshot } from "@/lib/recap/tally";

// A live game's counts survive a reload on the same laptop (Jed, Dec 5): ids
// and counts only, the last three games.

const PLAYER = "11111111-1111-4111-8111-111111111111";
const tally = (tiles: number): TallySnapshot => ({ tiles, players: [{ id: PLAYER, said: tiles, opened: tiles, tapped: 0, heldBack: 0, closedFast: 0 }] });

beforeEach(() => localStorage.clear());

describe("the recap checkpoint", () => {
  it("gives back what was saved for a game, and nothing for another", () => {
    writeCheckpoint("game-1", tally(4));
    expect(readCheckpoint("game-1")).toEqual(tally(4));
    expect(readCheckpoint("game-2")).toBeNull();
    writeCheckpoint("game-1", tally(9));
    expect(readCheckpoint("game-1")).toEqual(tally(9));
  });

  it("keeps the three newest games", () => {
    writeCheckpoint("game-1", tally(1), 1000);
    writeCheckpoint("game-2", tally(2), 2000);
    writeCheckpoint("game-3", tally(3), 3000);
    writeCheckpoint("game-4", tally(4), 4000);
    expect(readCheckpoint("game-1")).toBeNull();
    expect(readCheckpoint("game-2")).toEqual(tally(2));
    expect(readCheckpoint("game-4")).toEqual(tally(4));
  });

  it("clears one game and leaves the rest; the key goes when nothing is left", () => {
    writeCheckpoint("game-1", tally(1), 1000);
    writeCheckpoint("game-2", tally(2), 2000);
    clearCheckpoint("game-1");
    expect(readCheckpoint("game-1")).toBeNull();
    expect(readCheckpoint("game-2")).toEqual(tally(2));
    clearCheckpoint("game-2");
    expect(localStorage.length).toBe(0);
  });

  it("holds ids and counts and nothing else", () => {
    writeCheckpoint("game-1", tally(2));
    const stored = JSON.stringify(Object.values(localStorage).concat(Object.keys(localStorage).map((key) => localStorage.getItem(key) ?? "")));
    expect(stored).not.toMatch(/name|word|jersey|heard/i);
  });

  it("reads storage someone else wrote as nothing", () => {
    localStorage.setItem("spotter.recapTally.v1", "not json");
    expect(readCheckpoint("game-1")).toBeNull();
    localStorage.setItem("spotter.recapTally.v1", JSON.stringify({ "game-1": { at: 1, tally: { tiles: "many", players: [{ id: "Pruitt", said: 3 }] } } }));
    expect(readCheckpoint("game-1")).toEqual({ tiles: 0, players: [] });
  });
});
