import { describe, expect, it } from "vitest";
import type { DeepgramResults } from "@/lib/deepgram/config";
import { buildCoachEars, coachNames, hearCoach, noCoachesHeard } from "@/lib/live/coachSaid";

// Hearing a coach's name (Jed, Jan 2): their card opens on it, and a wrong card is worse than a missed one. Made-up names.

const team = (school: string, mascot: string, coach: string | null, players: string[] = []) => ({
  school,
  mascot,
  coach,
  players: players.map((name) => ({ first: name.split(" ")[0], last: name.split(" ").slice(1).join(" ") })),
});
const away = team("Westview", "Wolves", "Dana Whitlow", ["Marcus Bell", "Tyler Reyes"]);
const home = team("Central", "Cougars", "Ana Kessler-Dray", ["Jalen Price", "Ben Ostrowski"]);

function listener(game = { away, home }) {
  const ears = buildCoachEars(game);
  const memory = noCoachesHeard();
  let at = 0;
  return (text: string, final = true, connection = 1) => {
    const words = text.split(" ").map((word, i) => ({ word, start: at + i * 0.3, end: at + i * 0.3 + 0.25, confidence: 0.99 }));
    const results = {
      type: "Results",
      is_final: final,
      speech_final: final,
      start: at,
      duration: words.length * 0.3 + 1,
      channel: { alternatives: [{ transcript: text, confidence: 0.99, words }] },
    };
    if (final) at += words.length * 0.3 + 1;
    return hearCoach(ears, memory, results as unknown as DeepgramResults, connection);
  };
}
const opens = (text: string, game?: Parameters<typeof listener>[0], final = true) => {
  const { last } = listener(game)(text, final);
  return last?.fresh ? last.side : null;
};

describe("a coach's name", () => {
  it("is read from how it's typed", () => {
    expect(coachNames("Dana Whitlow")).toEqual({ first: "Dana", last: "Whitlow" });
    expect(coachNames("Dr. Dana Whitlow Jr.")).toEqual({ first: "Dana", last: "Whitlow" });
    expect(coachNames("Pete Van Horn")).toEqual({ first: "Pete", last: "Van Horn" });
    expect(coachNames("Whitlow")).toEqual({ first: null, last: "Whitlow" });
    expect(coachNames("")).toBeNull();
    // Typed without commas, or without a name.
    for (const typed of ["Dana Whitlow 9th year 171-98", "Dana Whitlow since 2014", "Dana Whitlow - 171-98", "Dana Whitlow in 9th year"])
      expect(coachNames(typed), typed).toEqual({ first: "Dana", last: "Whitlow" });
    expect(coachNames("Ana Kessler-Dray 13th season")).toEqual({ first: "Ana", last: "Kessler-Dray" });
    expect(coachNames("9th year")).toBeNull();
  });

  it("is heard with Coach, with the first name, and alone", () => {
    for (const line of ["a word with coach whitlow now", "and dana whitlow is up", "whitlow wants a timeout", "that's whitlow's call", "coach witlow calls it"])
      expect(opens(line), line).toBe("away");
    for (const line of ["coach kessler dray", "ana kessler-dray", "kessler is not happy", "coach dray"]) expect(opens(line), line).toBe("home");
  });

  it("isn't heard in a near miss alone, in Coach alone, or in somebody else's name", () => {
    for (const line of [
      "witlow brings it up",
      "the coach is up",
      "dana is up",
      "coach is not happy with that",
      "the wolves lead by nine",
      "bell to reyes",
      "coach bell",
    ])
      expect(opens(line), line).toBeNull();
  });

  it("alone waits for the settled words; with Coach it doesn't", () => {
    expect(opens("whitlow wants a timeout", undefined, false)).toBeNull();
    expect(opens("coach whitlow wants a timeout", undefined, false)).toBe("away");
  });

  it("needs Coach or the first name when a player could be meant", () => {
    for (const player of ["Robin Whitlow", "Robin Witlow"]) {
      const game = { away: { ...away, players: [...away.players, { first: "Robin", last: player.split(" ")[1] }] }, home };
      expect(opens("whitlow for three", game)).toBeNull();
      expect(opens("robin whitlow for three", game)).toBeNull();
      expect(opens("coach whitlow", game)).toBe("away");
      expect(opens("dana whitlow", game)).toBe("away");
    }
  });

  it("needs Coach when a player's whole name sounds the same", () => {
    const game = { away: { ...away, coach: "Steven Whitlow", players: [{ first: "Stephen", last: "Whitlow" }] }, home };
    expect(opens("stephen whitlow for three", game)).toBeNull();
    expect(opens("coach whitlow", game)).toBe("away");
  });

  it("isn't the latest name when a player was named after, even in an earlier guess", () => {
    const ears = buildCoachEars({ away, home });
    const hear = (text: string, final: boolean, players: string[], memory = noCoachesHeard()) => {
      const words = text.split(" ").map((word, i) => ({ word, start: i * 0.3, end: i * 0.3 + 0.25, confidence: 0.99 }));
      const results = {
        type: "Results",
        is_final: final,
        speech_final: final,
        start: 0,
        duration: 5,
        channel: { alternatives: [{ transcript: text, confidence: 0.99, words }] },
      };
      return { memory, heard: hearCoach(ears, memory, results as unknown as DeepgramResults, 1, players) };
    };
    const after = hear("whitlow watches price", false, ["price"]);
    expect(hear("whitlow watches price", true, [], after.memory).heard.last).toMatchObject({ fresh: true, latest: false });
    const before = hear("price looks to whitlow", false, ["price"]);
    expect(hear("price looks to whitlow", true, [], before.memory).heard.last).toMatchObject({ fresh: true, latest: true });
    // With a number: where it's said, and one written another way counts as the last.
    expect(hear("coach whitlow wants price number 11", true, ["price 11"]).heard.last).toMatchObject({ latest: false });
    expect(hear("price 11 to coach whitlow", true, ["price 11"]).heard.last).toMatchObject({ latest: true });
    expect(hear("coach whitlow wants twenty three", true, ["23"]).heard.last).toMatchObject({ latest: false });
  });

  it("needs them when it's a player's first name, or how a player's name is said", () => {
    const taylor = { away: { ...away, coach: "Pat Taylor", players: [{ first: "Taylor", last: "Reed" }] }, home };
    expect(opens("taylor drives", taylor)).toBeNull();
    expect(opens("coach taylor", taylor)).toBe("away");
    const wynn = { away: { ...away, coach: "Lee Gwynn", players: [{ first: "An", last: "Nguyen", forms: ["gwynn"] }] }, home };
    expect(opens("gwynn drives", wynn)).toBeNull();
    expect(opens("coach gwynn", wynn)).toBe("away");
  });

  it("with two coaches whose last names sound the same, needs the first", () => {
    const game = { away: { ...away, coach: "Dana Hansen" }, home: { ...home, coach: "Lee Hanson" } };
    for (const line of ["coach hansen", "coach hanson", "hansen", "hanson"]) expect(opens(line, game), line).toBeNull();
    expect(opens("dana hanson", game)).toBe("away");
    expect(opens("lee hansen", game)).toBe("home");
  });

  it("needs them too when it's an ordinary word, or part of a team's name", () => {
    for (const [coach, line] of [
      ["Rob Young", "a young bench tonight"],
      ["Kim Central", "central leads by two"],
      ["Al Quarter", "the third quarter"],
    ]) {
      const game = { away: { ...away, coach }, home };
      expect(opens(line, game), line).toBeNull();
      expect(opens(`coach ${coach.split(" ")[1].toLowerCase()} is up`, game), coach).toBe("away");
    }
  });

  it("with two coaches who share a last name, needs the first", () => {
    const game = { away, home: { ...home, coach: "Lee Whitlow" } };
    expect(opens("coach whitlow", game)).toBeNull();
    expect(opens("lee whitlow", game)).toBe("home");
    expect(opens("dana whitlow", game)).toBe("away");
  });

  it("with no coaches, hears nothing", () => {
    expect(opens("coach whitlow", { away: { ...away, coach: null }, home: { ...home, coach: null } })).toBeNull();
  });

  it("is new once, however many results it comes in, and again when said again or after a reconnect", () => {
    const say = listener();
    expect(say("coach whitlow", false).last).toMatchObject({ side: "away", fresh: true });
    expect(say("coach whitlow wants", false).last).toMatchObject({ fresh: false });
    expect(say("coach whitlow wants a timeout").last).toMatchObject({ fresh: false });
    expect(say("and whitlow gets it").last).toMatchObject({ fresh: true });
    expect(say("coach whitlow", true, 2).last).toMatchObject({ fresh: true });
  });

  it("is the last one named", () => {
    expect(listener()("coach whitlow and coach kessler").last).toMatchObject({ side: "home" });
  });

  it("is taken back when the settled words don't have it", () => {
    const say = listener();
    say("coach whitlow", false);
    expect(say("coach wants a timeout")).toEqual({ last: null, gone: ["away"] });
    const kept = listener();
    kept("coach whitlow", false);
    expect(kept("coach whitlow").gone).toEqual([]);
    expect(kept("and a foul").gone).toEqual([]);
  });
});
