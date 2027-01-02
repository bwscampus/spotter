import { describe, expect, it } from "vitest";
import type { DeepgramResults } from "@/lib/deepgram/config";
import { CALL_WORDS } from "@/lib/live/gameWords";
import {
  buildVoice,
  KEYTERMS_MAX_LETTERS,
  hear,
  keyClose,
  MAX_KEYTERMS,
  NAMES_MAX_LETTERS,
  notHearing,
  NOT_HEARING_AFTER_MS,
  pressX,
  NO_WORDS,
  SETTLED,
  step,
  stretchOf,
  takeBack,
  wrongHearing,
  withPick,
  type VoiceGame,
  type VoicePlayer,
  type Waiting,
} from "@/lib/live/voice";
import { spokenForms } from "@/lib/rosters/spokenForms";

// The voice step (Phase 5, Jed, Dec 3): the real matcher, made-up players,
// and Deepgram results written by hand. What opens, what closes, and what
// a pick or a scoring word changes.

let ids = 0;
function player(first: string, last: string, jersey: string): VoicePlayer {
  ids += 1;
  return {
    rosterId: `00000000-0000-4000-8000-${String(ids).padStart(12, "0")}`,
    jersey,
    first_name: first,
    last_name: last,
    spoken_forms: spokenForms(last),
    spot_mode: "normal",
  };
}

const comets = [player("Bao", "Nguyen", "1"), player("Darius", "Carter", "23"), player("Siosaia", "Tuipulotu", "13")];
const falcons = [player("Jaylen", "Pruitt", "0"), player("Isaiah", "Carter", "11"), player("Mason", "Feld", "22")];
const [nguyen, dariusCarter, tuipulotu] = comets;
const [pruitt, isaiahCarter, feld] = falcons;

const game: VoiceGame = {
  sport: "basketball",
  home: { school: "Ashford Glen", mascot: "Falcons" },
  away: { school: "Kettle Creek", mascot: "Comets" },
  voice: { home: falcons, away: comets },
};

let at = 0;
/** One Deepgram result: the words, a quarter second apart, from where the last result ended. */
function heard(text: string, isFinal = true): DeepgramResults {
  const words = text.split(/\s+/).map((word, i) => ({ word, start: at + i * 0.25, end: at + i * 0.25 + 0.2, confidence: 0.99 }));
  const result: DeepgramResults = {
    type: "Results",
    is_final: isFinal,
    speech_final: isFinal,
    start: at,
    duration: words.length * 0.25,
    channel: { alternatives: [{ transcript: text, confidence: 0.99, words }] },
  };
  if (isFinal) at += words.length * 0.25 + 1;
  return result;
}

/** A fresh matcher and a runner that feeds it results the way the live screen does, and keeps what step() says is up. */
function listen(picks: ReadonlySet<string> = new Set()) {
  const voice = buildVoice(game);
  let shown: string[] = [];
  let waiting: Pick<Waiting, "held" | "deferred"> = SETTLED;
  let now = 0;
  const rows: string[] = [];
  return {
    voice,
    say(text: string, isFinal = true, gap = 6000, connection = 1) {
      now += gap; // Past the matcher's 4-second repeat window, unless a test says otherwise.
      return this.take(heard(text, isFinal), connection);
    },
    /** One result as it came, words timed by hand. */
    take(result: DeepgramResults, connection = 1) {
      const outcome = hear(voice, result, connection, now, now);
      rows.push(...outcome.rows.map((r) => `${r.type}${r.reason ? `:${r.reason}` : ""} ${r.word}`));
      const next = step(voice, shown, outcome, result.channel.alternatives[0].words, picks, { ...waiting, ...stretchOf(result, connection) });
      shown = next.shown;
      waiting = { held: next.held, deferred: next.deferred };
      return next;
    },
    /** Esc on this player's tile, opened by voice alone, as the live screen does it. */
    esc(id: string) {
      const slot = keyClose([id], 0, shown, new Map([[id, []]]))!.wrong!;
      const outcome = takeBack(voice, slot, now);
      rows.push(...outcome.rows.map((r) => `${r.type}${r.reason ? `:${r.reason}` : ""} ${r.word}`));
      const next = step(voice, shown, outcome, [], picks, { ...waiting, ...NO_WORDS });
      shown = next.shown;
      waiting = { held: next.held, deferred: next.deferred };
      return next;
    },
    get shown() {
      return shown;
    },
    get rows() {
      return rows;
    },
  };
}

const opened = (s: ReturnType<typeof step>) => s.open.map((o) => o.id);

describe("buildVoice", () => {
  it("links every player the matcher can put up to their tile", () => {
    const { idOfSlot } = buildVoice(game);
    expect([...idOfSlot.values()].sort()).toEqual([...comets, ...falcons].map((p) => p.rosterId).sort());
  });

  // Told only names, Deepgram heard "Echeverria" in "At guard" on the practice calls, sometimes in the settled words too.
  // With the call's everyday words beside them it nearly stopped (Jan 1, docs/DECISIONS.md).
  it("tells Deepgram both teams' names, then the last names, the teams taking turns, then the sport's everyday words", () => {
    const { keyterms } = buildVoice(game);
    expect(keyterms.slice(0, 6)).toEqual(["Ashford Glen", "Falcons", "Kettle Creek", "Comets", "Pruitt", "Nguyen"]);
    expect(keyterms.filter((term) => term === "Carter")).toHaveLength(1);
    // "quarter" sounds like Carter, so it stays out of this game.
    expect(keyterms.slice(-CALL_WORDS.basketball!.length + 1)).toEqual(CALL_WORDS.basketball!.filter((word) => word !== "quarter"));
    expect(keyterms).toContain("at guard");
  });

  it("leaves out an everyday word that sounds like somebody in the game, or Deepgram would write it for the name", () => {
    const steele = player("Rowan", "Steele", "41");
    const { keyterms } = buildVoice({ ...game, voice: { home: [pruitt, steele], away: [nguyen] } });
    expect(keyterms).toContain("Steele");
    expect(keyterms).not.toContain("steal");
    expect(keyterms).toContain("quarter");
  });

  it("gives a sport with no word list only the names", () => {
    const { keyterms } = buildVoice({ ...game, sport: "volleyball", voice: { home: [pruitt], away: [nguyen] } });
    expect(keyterms.slice(4)).toEqual(["Pruitt", "Nguyen"]);
  });

  it("leaves the everyday words out when the list would be too long for Deepgram, which refuses the whole connection past its limit", () => {
    const team = (letter: string) => Array.from({ length: 20 }, (_, i) => player("A", `Longername${letter}${String.fromCharCode(97 + i)}`, String(i)));
    const { keyterms } = buildVoice({ ...game, voice: { home: team("h"), away: team("a") } });
    expect(keyterms.join(" ").length).toBeLessThanOrEqual(KEYTERMS_MAX_LETTERS);
    expect(keyterms).toHaveLength(44);
    expect(keyterms).not.toContain("guard");
  });

  // Two teams of 90, every last name different: "Homenameaa", "Awaynamebd"...
  const football = (home: string, away: string): VoiceGame => {
    const team = (name: string) =>
      Array.from({ length: 90 }, (_, i) =>
        player("A", `${name}${String.fromCharCode(97 + (i % 26))}${String.fromCharCode(97 + Math.floor(i / 26))}`, String(i)),
      );
    return { ...game, sport: "football", voice: { home: team(home), away: team(away) } };
  };

  // Two full football rosters of hard last names were 1,365 letters, and Deepgram refused the whole connection: no voice all game (Jan 1).
  it("stops the last names at a length Deepgram takes, each team keeping its earliest players, and everyone is still listened for", () => {
    const big = football("Szczepanow", "Mkhuchukwu");
    const { keyterms, idOfSlot } = buildVoice(big);
    expect(keyterms.join(" ").length).toBeLessThanOrEqual(NAMES_MAX_LETTERS);
    const names = keyterms.slice(4);
    expect(keyterms.slice(0, 4)).toEqual(["Ashford Glen", "Falcons", "Kettle Creek", "Comets"]);
    // In turns from the top of each roster, nobody skipped, until the next name would be too much.
    const inTurns = big.voice.home.flatMap((p, i) => [p.last_name, big.voice.away[i]!.last_name]);
    expect(names).toEqual(inTurns.slice(0, names.length));
    expect([...keyterms, inTurns[names.length]].join(" ").length).toBeGreaterThan(NAMES_MAX_LETTERS);
    expect(idOfSlot.size).toBe(180);
  });

  // Deepgram takes more tokens for an accented letter: 590 letters of made-up Czech-style names were refused (Jan 1).
  it("counts an accented letter as three, so a game of accented names isn't refused either", () => {
    const { keyterms, idOfSlot } = buildVoice(football("Řehůřek", "Dvořáčk"));
    const accents = keyterms.join("").match(/[^\x00-\x7f]/g)!.length;
    expect(keyterms.join(" ").length + 2 * accents).toBeLessThanOrEqual(NAMES_MAX_LETTERS);
    expect(keyterms.length).toBeGreaterThan(30);
    expect(idOfSlot.size).toBe(180);
  });

  it("stops at the most names too, when they're short", () => {
    const voice = buildVoice(football("Q", "Z"));
    expect(voice.keyterms).toHaveLength(MAX_KEYTERMS);
    expect(voice.keyterms.join(" ").length).toBeLessThanOrEqual(NAMES_MAX_LETTERS);
    expect(voice.idOfSlot.size).toBe(180);
  });

  it("leaves out a player whose spotting is off", () => {
    const off = { ...feld, spot_mode: "off" as const };
    const voice = buildVoice({ ...game, voice: { home: [pruitt, isaiahCarter, off], away: comets } });
    expect([...voice.idOfSlot.values()]).not.toContain(feld.rosterId);
  });
});

describe("step", () => {
  it("opens the player named", () => {
    const run = listen();
    expect(opened(run.say("drives the lane nguyen"))).toEqual([nguyen.rosterId]);
    expect(run.shown).toEqual([nguyen.rosterId]);
  });

  it("opens several in the order they were said, the last one newest", () => {
    const run = listen();
    expect(opened(run.say("nguyen kicks it to tuipulotu"))).toEqual([nguyen.rosterId, tuipulotu.rosterId]);
  });

  it("a fourth name closes the one named longest ago", () => {
    const run = listen();
    run.say("nguyen");
    run.say("tuipulotu");
    run.say("pruitt");
    const fourth = run.say("feld");
    expect(opened(fourth)).toEqual([feld.rosterId]);
    expect(fourth.close).toEqual([nguyen.rosterId]);
  });

  it("opens both players who share a last name said alone (Jed, Dec 3)", () => {
    const run = listen();
    const both = run.say("on the baseline carter with it");
    expect(opened(both).sort()).toEqual([dariusCarter.rosterId, isaiahCarter.rosterId].sort());
    expect(both.open.find((o) => o.id === isaiahCarter.rosterId)?.namesakes).toEqual([dariusCarter.rosterId]);
  });

  it("opens one when the first name says which", () => {
    const run = listen();
    expect(opened(run.say("isaiah carter with it"))).toEqual([isaiahCarter.rosterId]);
  });

  it("opens only the pick when the game has one", () => {
    const run = listen(new Set([dariusCarter.rosterId]));
    const one = run.say("carter with it");
    expect(opened(one)).toEqual([dariusCarter.rosterId]);
    expect(one.open[0].namesakes).toEqual([]);
  });

  it("puts scoring stats first when a scoring word comes just before the name", () => {
    const run = listen();
    expect(run.say("bucket pruitt").open).toEqual([{ id: pruitt.rosterId, scoring: true, namesakes: [] }]);
    // Said again once it's up, the matcher reports it again; the board leaves an open tile as it is (test/boardWriter.test.ts).
    expect(run.say("pruitt brings it up").open[0]).toEqual({ id: pruitt.rosterId, scoring: false, namesakes: [] });
    expect(run.say("feld passes").open[0].scoring).toBe(false);
  });

  it("closes what a final result takes back", () => {
    const run = listen();
    // The interim heard a name the final doesn't have.
    at += 10;
    const interim = run.say("pruitt", false);
    expect(opened(interim)).toEqual([pruitt.rosterId]);
    const final = run.say("fruit");
    expect(final.close).toEqual([pruitt.rosterId]);
  });

  it("changes nothing for words with no name in them", () => {
    const run = listen();
    run.say("nguyen");
    expect(run.say("timeout on the floor")).toEqual({ open: [], close: [], shown: [nguyen.rosterId], held: [], deferred: [] });
  });
});

describe("game words (Jed, Dec 3)", () => {
  it("never opens a player for a game word the matcher hears a name in: 'fourth quarter' isn't Carter", () => {
    const run = listen();
    run.say("nguyen");
    run.say("tuipulotu");
    run.say("pruitt");
    // The practice call's miss: the matcher scores "quarter" against Carter above its threshold.
    const quarter = run.say("two minutes to go in the fourth quarter");
    expect(quarter.open).toEqual([]);
    // Nobody pushed off: the three stay up.
    expect(quarter.close).toEqual([]);
    expect(run.shown).toEqual([pruitt.rosterId, tuipulotu.rosterId, nguyen.rosterId]);
    expect(run.rows).toContain("near_miss:game_word quarter");
    expect(run.rows.some((r) => r.startsWith("wrong"))).toBe(false);
  });

  it("still opens the name itself, said right after", () => {
    const run = listen();
    run.say("fourth quarter");
    expect(opened(run.say("darius carter on the block"))).toEqual([dariusCarter.rosterId]);
  });
});

describe("numbers wait for the settled words (Jed, Dec 3)", () => {
  it("holds a number alone in a first guess, and opens it when the final keeps it", () => {
    const run = listen();
    at += 10;
    const guess = run.say("number 13", false);
    expect(guess.open).toEqual([]);
    expect(guess.held.map((h) => h.id)).toEqual([tuipulotu.rosterId]);
    const settled = run.say("number 13 siosaia", true, 800);
    expect(opened(settled)).toEqual([tuipulotu.rosterId]);
    expect(settled.held).toEqual([]);
  });

  it("drops a held number the final takes back, and never closes what it pushed off", () => {
    const run = listen();
    run.say("nguyen");
    run.say("pruitt");
    run.say("feld");
    at += 10;
    // The first guess hears a number; the settled words have none.
    const guess = run.say("number 13", false);
    expect(guess.open).toEqual([]);
    expect(guess.close).toEqual([]);
    const settled = run.say("a turnover on the floor", true, 800);
    expect(settled.open).toEqual([]);
    expect(settled.close).toEqual([]);
    expect(settled.held).toEqual([]);
  });

  it("opens a held number as soon as the name comes too, even as the matcher's repeat", () => {
    const run = listen();
    at += 10;
    expect(run.say("number 0", false).held.map((h) => h.id)).toEqual([pruitt.rosterId]);
    // The same first guess, grown: the matcher calls the name a repeat of the number it already has.
    const named = run.say("number 0 pruitt", false, 500);
    expect(opened(named)).toEqual([pruitt.rosterId]);
    expect(named.held).toEqual([]);
  });

  // The practice calls through real Deepgram (Jan 1): "number twenty…" was first guessed on its way to "twenty-three" just as
  // Deepgram settled the words before it, and #20, whom nobody said, opened.
  it("keeps holding a number when only the words before it settle, and drops it when its own words say another", () => {
    const run = listen();
    at += 10;
    const guess = run.say("number 13 tuipulotu at the other forward number 22", false);
    expect(opened(guess)).toEqual([tuipulotu.rosterId]);
    expect(guess.held.map((h) => h.id)).toEqual([feld.rosterId]);
    // Settled as far as "tuipulotu": nothing yet about the number after it.
    const before = run.say("number 13 tuipulotu", true, 400);
    expect(before.open).toEqual([]);
    expect(before.held.map((h) => h.id)).toEqual([feld.rosterId]);
    const settled = run.say("at the other forward number 23 darius carter", true, 1000);
    expect(opened(settled)).toEqual([dariusCarter.rosterId]);
    expect(settled.held).toEqual([]);
  });

  it("opens that number once its own words settle", () => {
    const run = listen();
    at += 10;
    run.say("number 13 tuipulotu at the other forward number 22", false);
    expect(run.say("number 13 tuipulotu", true, 400).open).toEqual([]);
    // heard() starts the next result a second later; the number's own stretch begins where the last one ended.
    at -= 1;
    expect(opened(run.say("at the other forward number 22", true, 1000))).toEqual([feld.rosterId]);
  });

  it('keeps holding it when what settled ends between "number" and the number', () => {
    const run = listen();
    at += 10;
    // Half a second between the two, as Deepgram timed it: past the matcher's own 0.4.
    const guess = heard("at the other forward number 22", false);
    guess.channel.alternatives[0].words[5].start += 0.5;
    run.take(guess);
    const before = run.say("at the other forward number", true, 400);
    expect(before.open).toEqual([]);
    expect(before.held.map((h) => h.id)).toEqual([feld.rosterId]);
  });

  it("opens the first of two numbers in one guess when its own words settle, not the second's", () => {
    const run = listen();
    at += 10;
    const guess = run.say("number 13 on the far side with number 22", false);
    expect(guess.held.map((h) => h.id).sort()).toEqual([feld.rosterId, tuipulotu.rosterId].sort());
    const settled = run.say("number 13 on the far", true, 400);
    expect(opened(settled)).toEqual([tuipulotu.rosterId]);
    expect(settled.held.map((h) => h.id)).toEqual([feld.rosterId]);
  });

  it("doesn't wait forever for a number from before a reconnect: Deepgram's clock starts over", () => {
    const run = listen();
    at += 500;
    expect(run.say("number 22", false).held.map((h) => h.id)).toEqual([feld.rosterId]);
    at = 0;
    const after = run.say("a turnover on the floor", true, 1000, 2);
    expect(after.held).toEqual([]);
  });

  it("doesn't hold a number the name came with", () => {
    const run = listen();
    at += 10;
    expect(opened(run.say("pruitt number 0", false))).toEqual([pruitt.rosterId]);
  });

  it("opens a name in a first guess at once", () => {
    const run = listen();
    at += 10;
    expect(opened(run.say("tuipulotu", false))).toEqual([tuipulotu.rosterId]);
  });

  it("opens a number in settled words at once", () => {
    const run = listen();
    expect(opened(run.say("number 13"))).toEqual([tuipulotu.rosterId]);
  });
});

describe("the × presses", () => {
  it("picks the namesake on the second × of the same player, and not before", () => {
    const counts = new Map<string, number>();
    expect(pressX(counts, "a", ["b"])).toBeNull();
    expect(pressX(counts, "a", ["b"])).toEqual(["b"]);
    // Counting starts over after a pick.
    expect(pressX(counts, "a", ["b"])).toBeNull();
  });

  it("doesn't count a × on a tile that opened alone", () => {
    const counts = new Map<string, number>();
    expect(pressX(counts, "a", [])).toBeNull();
    expect(pressX(counts, "a", [])).toBeNull();
    expect(pressX(counts, "a", ["b"])).toBeNull();
  });

  it("a new pick replaces the group's old one and leaves other groups alone", () => {
    const picks = withPick(new Set(["a", "z"]), ["b"], ["a", "b"]);
    expect([...picks].sort()).toEqual(["b", "z"]);
  });

  it("after two ×, the shared name opens only the namesake", () => {
    const counts = new Map<string, number>();
    let picks: ReadonlySet<string> = new Set();
    for (let press = 0; press < 2; press++) {
      const keep = pressX(counts, isaiahCarter.rosterId, [dariusCarter.rosterId]);
      if (keep) picks = withPick(picks, keep, [isaiahCarter.rosterId, dariusCarter.rosterId]);
    }
    expect(opened(listen(picks).say("carter again"))).toEqual([dariusCarter.rosterId]);
  });
});

describe("close keys (Jed, Dec 3)", () => {
  const shown = ["c", "b", "a"];
  const alone = new Map<string, string[]>([
    ["c", []],
    ["b", []],
  ]);

  it("takes back the newest when the voice step opened it alone", () => {
    expect(keyClose(["c", "b"], 0, shown, alone)).toEqual({ id: "c", wrong: 0 });
    expect(keyClose(["c", "b"], 1, shown, alone)).toEqual({ id: "b", wrong: 1 });
  });

  it("does nothing for 2 or 3 when there's no second or third tile", () => {
    expect(keyClose(["c"], 1, shown, alone)).toBeNull();
    expect(keyClose(["c", "b"], 2, shown, alone)).toBeNull();
  });

  it("only closes a tile opened by a tap, even when the matcher still has that player up", () => {
    expect(keyClose(["a"], 0, shown, alone)).toEqual({ id: "a", wrong: null });
  });

  it("only closes one of a shared-name pair", () => {
    const pair = new Map([["c", ["b"]]]);
    expect(keyClose(["c", "b"], 0, shown, pair)).toEqual({ id: "c", wrong: null });
  });
});

describe("said again within the matcher's 4 seconds", () => {
  it("a player said twice closes on the first Esc, and opens when said after that", () => {
    const run = listen();
    run.say("nguyen brings it up");
    run.say("nguyen for three", true, 1000);
    run.say("nguyen again", true, 1000);
    run.rows.length = 0;
    const closed = run.esc(nguyen.rosterId);
    expect(closed.open).toEqual([]);
    expect(closed.shown).toEqual([]);
    // One wrong match, whatever the matcher had counted since.
    expect(run.rows).toEqual(["wrong:announcer_said_wrong nguyen"]);
    expect(opened(run.say("nguyen", true, 1000))).toEqual([nguyen.rosterId]);
  });

  it("a player three others pushed off opens again when the ball comes back", () => {
    const run = listen();
    run.say("nguyen brings it up");
    run.say("to pruitt", true, 700);
    run.say("to feld", true, 700);
    run.say("inside to tuipulotu", true, 700);
    expect(run.shown).not.toContain(nguyen.rosterId);
    const back = run.say("back to nguyen", true, 700);
    expect(back.open).toEqual([{ id: nguyen.rosterId, scoring: false, namesakes: [], again: expect.objectContaining({ type: "repeat", word: "nguyen" }) }]);
    // Esc on it: the matcher has nothing to take back, so the hearing that opened it is what's logged as wrong.
    expect(keyClose([nguyen.rosterId], 0, run.shown, new Map([[nguyen.rosterId, []]]))).toEqual({ id: nguyen.rosterId, wrong: null });
    expect(wrongHearing(back.open[0].again!, 0)).toMatchObject({
      type: "wrong",
      reason: "announcer_said_wrong",
      word: "nguyen",
      slots: back.open[0].again!.slots,
    });
    // The next name leaves him up: the board itself keeps the three newest.
    expect(run.say("pruitt cuts", true, 5000).close).not.toContain(nguyen.rosterId);
  });

  it("a game word heard as their name still opens nobody", () => {
    const run = listen();
    run.say("carter brings it up");
    for (const name of ["to nguyen", "to pruitt", "to feld"]) run.say(name, true, 700);
    expect(run.say("quarter", true, 700).open).toEqual([]);
  });

  it("a shared last name opens the pick, and a number alone waits for settled words", () => {
    const run = listen(new Set([dariusCarter.rosterId]));
    run.say("carter brings it up");
    expect(run.say("carter again", true, 1000).open.map((o) => o.id)).toEqual([dariusCarter.rosterId]);
    run.say("number 13");
    at += 10;
    expect(run.say("number 13", false, 1000).open).toEqual([]);
  });
});

describe("Not hearing anything", () => {
  it("shows after 75 quiet seconds from when listening began or words last came", () => {
    expect(NOT_HEARING_AFTER_MS).toBe(75_000);
    expect(notHearing(74_999, 0, 0)).toBe(false);
    expect(notHearing(75_000, 0, 0)).toBe(true);
    expect(notHearing(100_000, 0, 30_000)).toBe(false);
    expect(notHearing(105_000, 0, 30_000)).toBe(true);
    // Listening started late (a reconnect): counted from then.
    expect(notHearing(100_000, 50_000, 0)).toBe(false);
  });
});
