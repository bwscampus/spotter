import { describe, expect, it } from "vitest";
import {
  EMPTY_HISTORY,
  MAX_HISTORY,
  applyStep,
  before,
  cleanNewPlayer,
  cleanPlayerEdit,
  heightWeight,
  inverse,
  playerName,
  record,
  redoStep,
  sharedNumbers,
  undoStep,
  type PlayerRow,
  type Step,
} from "@/lib/players";

// The team page's players (lib/players.ts): what an edit may hold, and undo
// and redo. Every name is made up.

const player = (id: string, jersey: string | null, first: string | null, last: string, extra: Partial<PlayerRow> = {}): PlayerRow => ({
  id,
  jersey,
  first,
  last,
  position: null,
  grade: null,
  height: null,
  weight: null,
  pronunciation: null,
  stats: [],
  storylines: [],
  ...extra,
});

const marcus = player("a", "0", "Marcus", "Okafor", { position: "QB", height: "6'1\"", weight: "185" });
const dante = player("b", "00", "Dante", "Velasquez");
const owen = player("c", "7", "Owen", "Harrow");

describe("an edit", () => {
  it("keeps one line per field, trims, and saves a blank as nothing", () => {
    expect(cleanPlayerEdit({ first: "  Marcus  ", position: "", pronunciation: " mar-TEE-nez " })).toEqual({
      ok: true,
      patch: { first: "Marcus", position: null, pronunciation: "mar-TEE-nez" },
    });
  });

  it("reads a number however it's typed, and says so when a name went in its box", () => {
    for (const typed of ["No. 7", "no 7", "Number 7", "#7*", "7"])
      expect(cleanPlayerEdit({ jersey: typed }), typed).toEqual({ ok: true, patch: { jersey: "7" } });
    for (const kept of ["00", "0", "3a"]) expect(cleanPlayerEdit({ jersey: kept })).toEqual({ ok: true, patch: { jersey: kept } });
    for (const not of ["Ana", "TBD", "?"]) {
      expect(cleanPlayerEdit({ jersey: not }), not).toEqual({ ok: false, message: "That isn't a number. Leave it empty if they don't have one yet." });
    }
  });

  it("never leaves a player without a last name", () => {
    expect(cleanPlayerEdit({ last: "   " })).toEqual({ ok: false, message: "A player needs a name." });
    expect(cleanPlayerEdit({ first: " ", last: "" })).toEqual({ ok: false, message: "A player needs a name." });
  });

  it("keeps a player who goes by one name, in whichever box it was typed, and a number typed with its #", () => {
    expect(cleanPlayerEdit({ first: "Pelé", last: "" })).toEqual({ ok: true, patch: { first: null, last: "Pelé" } });
    expect(cleanNewPlayer({ jersey: "# 22", first: "Pelé", last: "" })).toMatchObject({ ok: true, player: { jersey: "22", first: null, last: "Pelé" } });
    expect(cleanPlayerEdit({ jersey: "#" })).toEqual({ ok: true, patch: { jersey: null } });
  });

  it("takes stats and storylines one per line, drops blank lines, and keeps to the card's limits", () => {
    expect(cleanPlayerEdit({ storylines: "Three-year starter\n\n  Committed to Bayside  " })).toEqual({
      ok: true,
      patch: { storylines: ["Three-year starter", "Committed to Bayside"] },
    });
    expect(cleanPlayerEdit({ storylines: ["a", "b", "c", "d", "e", "f"] })).toMatchObject({ ok: false, message: "At most 5 storylines." });
    expect(cleanPlayerEdit({ storylines: ["x".repeat(81)] })).toMatchObject({ ok: false });
    expect(cleanPlayerEdit({ stats: Array(7).fill("YDS 10") })).toMatchObject({ ok: false, message: "At most 6 stat lines." });
  });

  it("refuses what isn't text, and drops fields it doesn't know", () => {
    expect(cleanPlayerEdit({ jersey: 7 })).toMatchObject({ ok: false });
    expect(cleanPlayerEdit(null)).toMatchObject({ ok: false });
    expect(cleanPlayerEdit({ owner_id: "x", grade: "Sr." })).toEqual({ ok: true, patch: { grade: "Sr." } });
    expect(cleanPlayerEdit({ jersey: "12345" })).toMatchObject({ ok: false });
  });

  it("a new player needs a last name, and an undone one keeps its place", () => {
    expect(cleanNewPlayer({ jersey: "9", first: "Theo" })).toMatchObject({ ok: false });
    expect(cleanNewPlayer({ jersey: "9", last: "Marchand", sortOrder: 3 })).toMatchObject({
      ok: true,
      player: { jersey: "9", last: "Marchand", sortOrder: 3, stats: [] },
    });
  });
});

describe("how a player reads", () => {
  it("name, height and weight, and shared numbers", () => {
    expect(playerName(marcus)).toBe("Marcus Okafor");
    expect(playerName(player("x", null, null, "Neymar"))).toBe("Neymar");
    expect(heightWeight(marcus)).toBe("6'1\" / 185");
    expect(heightWeight(player("x", null, null, "Y", { weight: "185" }))).toBe("185");
    expect(sharedNumbers([owen, player("d", "7", "Wesley", "Harrow"), marcus, dante])).toEqual(["7"]);
    // "0" and "00" are different numbers.
    expect(sharedNumbers([marcus, dante])).toEqual([]);
  });
});

describe("undo and redo", () => {
  it("an edit undoes to what it was and redoes to what it became", () => {
    const patch = { position: "QB, DB" };
    const step: Step = { kind: "edit", id: "a", before: before(marcus, patch), after: patch };
    expect(step.before).toEqual({ position: "QB" });
    const players = applyStep([marcus, dante], step);
    expect(players[0].position).toBe("QB, DB");
    const history = record(EMPTY_HISTORY, step);
    const undone = undoStep(history)!;
    expect(applyStep(players, inverse(undone.step))[0].position).toBe("QB");
    const redone = redoStep(undone.history)!;
    expect(redone.step).toBe(step);
    expect(redone.history).toEqual(history);
  });

  it("a delete undoes by putting the player back where they were", () => {
    const step: Step = { kind: "delete", player: dante, index: 1 };
    const players = applyStep([marcus, dante, owen], step);
    expect(players.map((p) => p.id)).toEqual(["a", "c"]);
    expect(applyStep(players, inverse(step)).map((p) => p.id)).toEqual(["a", "b", "c"]);
  });

  it("a new change clears redo, and history keeps the last hundred", () => {
    const step: Step = { kind: "edit", id: "a", before: { grade: null }, after: { grade: "Sr." } };
    const undone = undoStep(record(EMPTY_HISTORY, step))!;
    expect(record(undone.history, step).undone).toEqual([]);
    let history = EMPTY_HISTORY;
    for (let i = 0; i < MAX_HISTORY + 5; i++) history = record(history, step);
    expect(history.done).toHaveLength(MAX_HISTORY);
    expect(undoStep(EMPTY_HISTORY)).toBeNull();
    expect(redoStep(EMPTY_HISTORY)).toBeNull();
  });
});
