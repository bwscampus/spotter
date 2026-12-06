import { describe, expect, it } from "vitest";
import type { LogRow } from "@/lib/matching/matchLog";
import { cleanTally, MAX_COUNT, MAX_TALLY_PLAYERS, MAX_TILES } from "@/lib/recap/clean";
import { CLOSED_FAST_MS, createTally, type TallyRow } from "@/lib/recap/tally";

// The game's counts for the Post-Game Screen (Jed, Dec 5): what counts as a
// name said, a tile shown, a name held back and a tile closed right away.
// Every name is made up.

const PRUITT = "11111111-1111-4111-8111-111111111111";
const OKAFOR = "22222222-2222-4222-8222-222222222222";
const REYES_A = "33333333-3333-4333-8333-333333333333";
const REYES_B = "44444444-4444-4444-8444-444444444444";

const idOfSlot = new Map([
  ["Pruitt#0", PRUITT],
  ["Okafor#0", OKAFOR],
  ["Reyes#0", REYES_A],
  ["Reyes#1", REYES_B],
]);
const NO_PICKS: ReadonlySet<string> = new Set();

let clock = Date.parse("2026-12-11T19:00:00Z");
function row(type: LogRow["type"], name: string, more: Partial<LogRow> = {}): LogRow {
  clock += 10_000;
  return {
    at: new Date(clock).toISOString(),
    type,
    name,
    word: name.toLowerCase(),
    score: 1,
    threshold: 0.85,
    confidence: 0.9,
    source: "final",
    latencyMs: null,
    domMs: null,
    slots: type === "near_miss" ? undefined : [`${name}#0`],
    ...more,
  };
}

const of = (tally: ReturnType<typeof createTally>, id: string): Omit<TallyRow, "id"> =>
  tally.snapshot().players.find((p) => p.id === id) ?? { said: 0, opened: 0, tapped: 0, heldBack: 0, closedFast: 0 };

describe("names said", () => {
  it("counts a match and every repeat, and takes back what the matcher takes back", () => {
    const tally = createTally();
    tally.heard([row("match", "Pruitt"), row("repeat", "Pruitt"), row("match", "Okafor")], idOfSlot, NO_PICKS);
    expect(of(tally, PRUITT).said).toBe(2);
    expect(of(tally, OKAFOR).said).toBe(1);
    tally.heard([row("retracted", "Okafor")], idOfSlot, NO_PICKS);
    expect(of(tally, OKAFOR).said).toBe(0);
    // Never below nothing, and a player with nothing isn't in the snapshot.
    tally.heard([row("wrong", "Okafor", { reason: "announcer_said_wrong" })], idOfSlot, NO_PICKS);
    expect(tally.snapshot().players.map((p) => p.id)).toEqual([PRUITT]);
  });

  it("doesn't count a repeat twice when it takes a retracted match's place", () => {
    const tally = createTally();
    tally.heard([row("match", "Pruitt")], idOfSlot, NO_PICKS);
    tally.heard([row("repeat", "Pruitt")], idOfSlot, NO_PICKS);
    // The first hearing is taken back; the matcher writes the repeat again as a match on the next row.
    tally.heard([row("retracted", "Pruitt"), row("match", "Pruitt")], idOfSlot, NO_PICKS);
    expect(of(tally, PRUITT).said).toBe(1);
  });

  it("counts a new match that follows a take-back when no repeat was waiting", () => {
    const tally = createTally();
    tally.heard([row("match", "Pruitt")], idOfSlot, NO_PICKS);
    tally.heard([row("retracted", "Pruitt"), row("match", "Pruitt")], idOfSlot, NO_PICKS);
    expect(of(tally, PRUITT).said).toBe(1);
  });

  it("a number call counts for its player", () => {
    const tally = createTally();
    tally.heard([row("match", "Okafor", { word: "13", cue: "explicit", cueWord: "number" })], idOfSlot, NO_PICKS);
    expect(of(tally, OKAFOR).said).toBe(1);
  });

  it("a shared last name counts for both players, or only for the announcer's pick", () => {
    const both = { slots: ["Reyes#0", "Reyes#1"] };
    const noPick = createTally();
    noPick.heard([row("match", "Reyes", both)], idOfSlot, NO_PICKS);
    expect([of(noPick, REYES_A).said, of(noPick, REYES_B).said]).toEqual([1, 1]);

    const picked = createTally();
    picked.heard([row("match", "Reyes", both)], idOfSlot, new Set([REYES_B]));
    expect([of(picked, REYES_A).said, of(picked, REYES_B).said]).toEqual([0, 1]);
  });

  it("a number that narrows a shared name is one mention, of the one player", () => {
    const tally = createTally();
    const first = row("match", "Reyes", { slots: ["Reyes#0", "Reyes#1"] });
    // "Reyes… number ten", in the same breath: the matcher writes a second match row for the one player.
    const narrowed: LogRow = { ...first, at: new Date(Date.parse(first.at) + 600).toISOString(), slots: ["Reyes#1"], cue: "surname", cueWord: "reyes" };
    tally.heard([first], idOfSlot, NO_PICKS);
    tally.heard([narrowed], idOfSlot, NO_PICKS);
    expect([of(tally, REYES_A).said, of(tally, REYES_B).said]).toEqual([0, 1]);
  });

  it("skips rows that name nobody on the board", () => {
    const tally = createTally();
    tally.heard([row("conflict", "13", { slots: undefined }), row("match", "Nobody", { slots: ["Nobody#0"] })], idOfSlot, NO_PICKS);
    expect(tally.snapshot()).toEqual({ tiles: 0, players: [] });
  });
});

describe("held back", () => {
  const near = (score: number, more: Partial<LogRow> = {}) => row("near_miss", "Pruitt", { word: "prewitt", score, ...more });

  it("counts a hearing within a tenth of opening the tile, and nothing further off", () => {
    const tally = createTally();
    tally.heard([near(0.8)], idOfSlot, NO_PICKS); // 0.8 >= 0.85 * 0.9
    tally.heard([near(0.7)], idOfSlot, NO_PICKS);
    expect(of(tally, PRUITT).heldBack).toBe(1);
  });

  it("leaves out numbers, hearings dropped on purpose, and game words", () => {
    const tally = createTally();
    tally.heard(
      [
        near(0.8, { reason: "exact_only" }),
        near(0.8, { reason: "game_word" }),
        near(0.8, { cue: "explicit" }),
        near(0.8, { word: "quarter" }),
        near(0, { name: "13", word: "13", reason: "no_cue" }),
      ],
      idOfSlot,
      NO_PICKS,
    );
    expect(tally.snapshot().players).toEqual([]);
  });

  it("goes to everyone who shares the name, or only the pick", () => {
    const tally = createTally();
    tally.heard([row("near_miss", "Reyes", { word: "raise", score: 0.8 })], idOfSlot, NO_PICKS);
    tally.heard([row("near_miss", "Reyes", { word: "raise", score: 0.8 })], idOfSlot, new Set([REYES_A]));
    expect([of(tally, REYES_A).heldBack, of(tally, REYES_B).heldBack]).toEqual([2, 1]);
  });
});

describe("tiles", () => {
  it("counts every tile opened, by voice or by hand", () => {
    const tally = createTally();
    tally.opened(PRUITT, "call", 0);
    tally.opened(OKAFOR, "tap", 10);
    tally.opened(OKAFOR, "tap", 20);
    expect(tally.snapshot().tiles).toBe(3);
    expect(of(tally, PRUITT)).toMatchObject({ opened: 1, tapped: 0 });
    expect(of(tally, OKAFOR)).toMatchObject({ opened: 0, tapped: 2 });
  });

  it("a voice-opened tile closed by × within two seconds, or by a key, was closed right away", () => {
    const tally = createTally();
    tally.opened(PRUITT, "call", 1000);
    tally.closed(PRUITT, "x", 1000 + CLOSED_FAST_MS);
    tally.opened(PRUITT, "call", 5000);
    tally.closed(PRUITT, "x", 5000 + CLOSED_FAST_MS + 1);
    tally.opened(PRUITT, "call", 9000);
    tally.closed(PRUITT, "key", 60_000);
    expect(of(tally, PRUITT)).toMatchObject({ opened: 3, closedFast: 2 });
  });

  it("never counts a tile the board took down, a tapped tile, or a close with nothing open", () => {
    const tally = createTally();
    tally.opened(PRUITT, "call", 0);
    tally.closed(PRUITT, "board", 100);
    tally.opened(OKAFOR, "tap", 0);
    tally.closed(OKAFOR, "x", 100);
    tally.closed(OKAFOR, "key", 200);
    // Tapped after voice opened and something else closed it: the tap is what's open now.
    tally.opened(PRUITT, "tap", 300);
    tally.closed(PRUITT, "key", 400);
    expect(of(tally, PRUITT).closedFast).toBe(0);
    expect(of(tally, OKAFOR).closedFast).toBe(0);
  });
});

describe("a booth partner's opens (Jed, Dec 6)", () => {
  it("count as tiles shown, never as this mic's opens or taps", () => {
    const tally = createTally();
    tally.opened(PRUITT, "partner", 0);
    tally.opened(OKAFOR, "call", 0);
    expect(tally.snapshot().tiles).toBe(2);
    expect(of(tally, PRUITT)).toEqual({ said: 0, opened: 0, tapped: 0, heldBack: 0, closedFast: 0 });
    expect(of(tally, OKAFOR).opened).toBe(1);
  });

  it("a partner's tile closed right away isn't this mic's wrong tile", () => {
    const tally = createTally();
    tally.opened(PRUITT, "partner", 0);
    tally.closed(PRUITT, "x", 100);
    expect(of(tally, PRUITT).closedFast).toBe(0);
  });
});

describe("snapshot and restore", () => {
  it("starts again from a saved snapshot, and says when something changed", () => {
    const first = createTally();
    first.opened(PRUITT, "call", 0);
    first.heard([row("match", "Pruitt")], idOfSlot, NO_PICKS);
    const saved = first.snapshot();

    const second = createTally(saved);
    expect(second.snapshot()).toEqual(saved);
    const before = second.version();
    second.opened(OKAFOR, "tap", 0);
    expect(second.version()).toBeGreaterThan(before);
    expect(second.snapshot().tiles).toBe(2);
    // The saved snapshot isn't the tally's own rows.
    expect(saved.players.find((p) => p.id === PRUITT)?.opened).toBe(1);
    expect(saved.tiles).toBe(1);
  });
});

describe("cleanTally", () => {
  const good = { id: PRUITT, said: 3, opened: 2, tapped: 1, heldBack: 0, closedFast: 1 };

  it("keeps a real snapshot as it is", () => {
    expect(cleanTally({ tiles: 3, players: [good] })).toEqual({ tiles: 3, players: [good] });
  });

  it("refuses what isn't a snapshot at all", () => {
    for (const bad of [null, undefined, "x", 4, [], { tiles: 1 }, { tiles: 1, players: "no" }]) expect(cleanTally(bad)).toBeNull();
    expect(cleanTally({ tiles: 0, players: Array.from({ length: MAX_TALLY_PLAYERS + 1 }, () => good) })).toBeNull();
  });

  it("drops rows without a real id, repeats of an id, and rows with nothing in them", () => {
    const cleaned = cleanTally({
      tiles: 2,
      players: [
        good,
        { ...good, said: 9 },
        { ...good, id: "Pruitt" },
        { ...good, id: 7 },
        null,
        { id: OKAFOR, said: 0, opened: 0, tapped: 0, heldBack: 0, closedFast: 0 },
      ],
    });
    expect(cleaned).toEqual({ tiles: 2, players: [good] });
  });

  it("holds every count to a whole number in range, and closed-right-away to tiles voice opened", () => {
    const cleaned = cleanTally({
      tiles: MAX_TILES + 5,
      players: [{ id: PRUITT.toUpperCase(), said: 1e9, opened: 2.9, tapped: -4, heldBack: "3", closedFast: 7, name: "Pruitt" }],
    });
    expect(cleaned).toEqual({ tiles: MAX_TILES, players: [{ id: PRUITT, said: MAX_COUNT, opened: 2, tapped: 0, heldBack: 0, closedFast: 2 }] });
    expect(cleanTally({ tiles: Number.NaN, players: [] })).toEqual({ tiles: 0, players: [] });
  });
});
