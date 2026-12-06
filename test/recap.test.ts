import { describe, expect, it } from "vitest";
import type { LogRow } from "@/lib/matching/matchLog";
import { heardSpellings, nameKey, teachOffers } from "@/lib/recap/heard";
import { cleanScore, scoreLabel, toHomeAway } from "@/lib/recap/score";
import { missedRows, topSaid, type Counted } from "@/lib/recap/summary";
import { canTeach, heardForm, MAX_HEARD_AS, type TeachPlayer } from "@/lib/recap/teach";
import { reasonLine, type RecapPlayer } from "@/lib/recap/view";
import { spokenForms } from "@/lib/rosters/spokenForms";

// The Post-Game Screen's lists, score and Teach check (Jed, Dec 5). Every name is made up.

let next = 1;
const player = (last: string, first = "Sam"): RecapPlayer => ({
  id: `p${next++}`,
  teamId: "t1",
  team: "Falcons",
  jersey: "4",
  first,
  last,
  pronunciation: null,
});
const counted = (last: string, counts: Partial<Omit<Counted, "player">>): Counted => ({
  player: player(last),
  said: 0,
  opened: 0,
  tapped: 0,
  heldBack: 0,
  closedFast: 0,
  ...counts,
});

describe("topSaid", () => {
  it("lists the most-named players, most first, five at most, and nobody who wasn't named", () => {
    const rows = [
      counted("Abara", { said: 3 }),
      counted("Brandt", { said: 11 }),
      counted("Castellano", { said: 0, tapped: 4 }),
      counted("Delacroix", { said: 7 }),
      counted("Eze", { said: 3 }),
      counted("Farrow", { said: 1 }),
      counted("Gallardo", { said: 2 }),
    ];
    expect(topSaid(rows).map((r) => `${r.player.last} ${r.count}`)).toEqual(["Brandt 11", "Delacroix 7", "Abara 3", "Eze 3", "Gallardo 2"]);
    expect(topSaid([])).toEqual([]);
  });
});

describe("missedRows", () => {
  it("lists a held-back name, a tile closed right away, and a tile only ever opened by hand", () => {
    const rows = [
      counted("Abara", { heldBack: 1 }),
      counted("Brandt", { opened: 4, said: 4, closedFast: 2 }),
      counted("Castellano", { tapped: 2 }),
      // One tap is just a tap; taps on a name that was heard aren't a miss; neither is a clean game.
      counted("Delacroix", { tapped: 1 }),
      counted("Eze", { tapped: 5, said: 2 }),
      counted("Farrow", { tapped: 3, opened: 1 }),
      counted("Gallardo", { said: 9, opened: 9 }),
    ];
    const missed = missedRows(rows);
    expect(missed.map((r) => r.player.last)).toEqual(["Brandt", "Castellano", "Abara"]);
    expect(missed.map(reasonLine)).toEqual(["Closed right away twice", "Opened by hand twice", "Almost opened once"]);
  });

  it("puts the most missed first, and doesn't count taps for a player listed for another reason", () => {
    const missed = missedRows([counted("Abara", { heldBack: 1, tapped: 1 }), counted("Brandt", { heldBack: 3, closedFast: 1, opened: 1, said: 1 })]);
    expect(missed.map((r) => [r.player.last, r.heldBack, r.closedFast, r.tapped])).toEqual([
      ["Brandt", 3, 1, 0],
      ["Abara", 1, 0, 0],
    ]);
  });
});

describe("the final score", () => {
  it("is both whole numbers from 0 to 999, or neither", () => {
    expect(cleanScore(51, 58)).toEqual({ first: 51, second: 58 });
    expect(cleanScore(0, 0)).toEqual({ first: 0, second: 0 });
    expect(cleanScore(null, null)).toEqual({ first: null, second: null });
    for (const [a, b] of [
      [51, null],
      [null, 58],
      [-1, 3],
      [1000, 3],
      [2.5, 3],
      ["51", 58],
      [undefined, undefined],
    ])
      expect(cleanScore(a, b)).toBeNull();
  });

  it("reads in the order the teams are named: away first, or Team 1 first at a neutral site", () => {
    expect(toHomeAway(false, 51, 58)).toEqual({ away: 51, home: 58 });
    expect(toHomeAway(true, 51, 58)).toEqual({ home: 51, away: 58 });
    expect(scoreLabel(false, 58, 51)).toBe("51-58");
    expect(scoreLabel(true, 58, 51)).toBe("58-51");
    expect(scoreLabel(false, null, null)).toBeNull();
  });
});

const near = (name: string, word: string, more: Partial<LogRow> = {}): LogRow => ({
  at: "2026-12-11T19:00:00.000Z",
  type: "near_miss",
  name,
  word,
  score: 0.8,
  threshold: 0.85,
  confidence: 0.9,
  source: "final",
  latencyMs: null,
  domMs: null,
  ...more,
});

describe("heardSpellings", () => {
  it("gives each held-back name the spelling the mic wrote most, the latest on a tie", () => {
    const heard = heardSpellings([
      near("Przybylski", "Shabilsky"),
      near("Przybylski", "prisbilski"),
      near("Przybylski", "shabilsky"),
      near("Okafor", "ochre for"),
      near("Okafor", "oak afore"),
    ]);
    expect(heard.get(nameKey("Przybylski"))).toEqual(["shabilsky", "prisbilski"]);
    expect(heard.get(nameKey("Okafor"))).toEqual(["oak afore", "ochre for"]);
  });

  it("reads only what the held-back count reads: no numbers, no dropped hearings, no game words, nothing far off", () => {
    const heard = heardSpellings([
      near("Carter", "quarter"),
      near("Carter", "garter", { score: 0.6 }),
      near("Carter", "cartier", { reason: "exact_only" }),
      near("Carter", "13", { cue: "explicit" }),
      { ...near("Carter", "carter"), type: "match", score: 1 },
    ]);
    expect(heard.size).toBe(0);
  });

  it("keys a name the way the matcher groups it", () => {
    expect(nameKey("Roberts Jr.")).toBe(nameKey("roberts"));
    expect(heardSpellings([near("Roberts Jr.", "robarts")]).get(nameKey("Roberts"))).toEqual(["robarts"]);
  });
});

describe("canTeach", () => {
  const teach = (id: string, last: string, more: Partial<TeachPlayer> = {}): TeachPlayer => ({
    id,
    last,
    forms: spokenForms(last),
    spotMode: "normal",
    taught: 0,
    ...more,
  });
  const home = [teach("h1", "Przybylski"), teach("h2", "Carter"), teach("h3", "Whitcombe")];
  const away = [teach("a1", "Shabinsky"), teach("a2", "Okafor"), teach("a3", "Okafor")];

  it("allows a spelling that sounds like nobody else in the game", () => {
    expect(canTeach("Prisbilski", "h1", home, away)).toBeNull();
    expect(heardForm("  Oak   Afore ")).toBe("oak afore");
  });

  it("refuses a game word, a few letters, a long line, and a spelling the player already has", () => {
    expect(canTeach("quarter", "h2", home, away)).toBe("game_word");
    expect(canTeach("car", "h2", home, away)).toBe("short");
    expect(canTeach("x".repeat(41), "h2", home, away)).toBe("long");
    expect(canTeach("Carter", "h2", home, away)).toBe("known");
  });

  it("refuses a spelling that sounds like another player, on either team", () => {
    expect(canTeach("shabinski", "h1", home, away)).toBe("sounds_like");
    expect(canTeach("witcomb", "a2", home, away)).toBe("sounds_like");
  });

  it("lets brothers be taught together: their shared name isn't another player", () => {
    expect(canTeach("oak afore", "a2", home, away)).toBeNull();
  });

  it("the offer is the most-written spelling that's safe to teach, not just the most written", () => {
    const missed = [{ player: { ...player("Przybylski"), id: "h1" }, heldBack: 5, closedFast: 0, tapped: 0 }];
    // "shabinski" was written most, and sounds like the other team's Shabinsky: the next spelling is offered instead.
    const rows = [
      near("Przybylski", "shabinski"),
      near("Przybylski", "shabinski"),
      near("Przybylski", "shabinski"),
      near("Przybylski", "prisbilski"),
      near("Przybylski", "prisbilski"),
    ];
    expect(teachOffers(rows, missed, { home, away })).toEqual({ h1: "prisbilski" });
    // Nothing safe, or nothing held back: no offer.
    expect(teachOffers(rows.slice(0, 3), missed, { home, away })).toEqual({});
    expect(teachOffers(rows, [{ ...missed[0], heldBack: 0, tapped: 2 }], { home, away })).toEqual({});
  });

  it("refuses a player who's gone, switched off, or already taught eight spellings", () => {
    expect(canTeach("prisbilski", "nobody", home, away)).toBe("gone");
    expect(canTeach("prisbilski", "h1", [teach("h1", "Przybylski", { spotMode: "off" })], away)).toBe("gone");
    expect(canTeach("prisbilski", "h1", [teach("h1", "Przybylski", { taught: MAX_HEARD_AS })], away)).toBe("full");
  });
});
