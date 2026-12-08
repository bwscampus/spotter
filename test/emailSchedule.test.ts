import { describe, expect, it } from "vitest";
import { dueGameEmails, dueOffSeason, localDate, zonedTime, type EmailOwner, type ScheduledGame, type TipsAccount } from "@/lib/email/schedule";

// Made-up games (TECH_RULES 10). The varsity game: Friday Dec 11, 2026, 7 PM in
// Los Angeles, which is 03:00 UTC on Saturday the 12th.
const LA = "America/Los_Angeles";
const at = (iso: string) => new Date(iso);

function game(over: Partial<ScheduledGame> = {}): ScheduledGame {
  return {
    id: "g1",
    ownerId: "o1",
    status: "draft",
    startsAt: at("2026-12-12T03:00:00Z"),
    timeZone: LA,
    scheduledAt: at("2026-12-01T18:00:00Z"),
    reminders: true,
    recapSaved: false,
    ...over,
  };
}

const on: EmailOwner = { reminderEmails: true, recapEmails: true };
const owners = (owner: EmailOwner = on) => new Map([["o1", owner]]);
const due = (games: ScheduledGame[], now: string, owner?: EmailOwner) =>
  dueGameEmails(games, owners(owner), at(now)).map((email) => `${email.kind} ${email.key} ${email.games.map((g) => g.id).join(",")}`);

describe("time zones", () => {
  it("finds 9 AM in the game's own time zone", () => {
    expect(zonedTime("2026-12-10", 9, 0, LA).toISOString()).toBe("2026-12-10T17:00:00.000Z");
    expect(zonedTime("2026-12-10", 9, 0, "America/New_York").toISOString()).toBe("2026-12-10T14:00:00.000Z");
  });

  it("follows daylight saving on the days the clocks change", () => {
    // Spring forward, Sunday March 14, 2027: Chicago goes from UTC-6 to UTC-5.
    expect(zonedTime("2027-03-13", 9, 0, "America/Chicago").toISOString()).toBe("2027-03-13T15:00:00.000Z");
    expect(zonedTime("2027-03-14", 9, 0, "America/Chicago").toISOString()).toBe("2027-03-14T14:00:00.000Z");
    // Fall back, Sunday November 1, 2026.
    expect(zonedTime("2026-11-01", 8, 0, "America/Chicago").toISOString()).toBe("2026-11-01T14:00:00.000Z");
    // Arizona never changes.
    expect(zonedTime("2027-03-14", 9, 0, "America/Phoenix").toISOString()).toBe("2027-03-14T16:00:00.000Z");
  });

  it("names a late game by its own date, not UTC's", () => {
    expect(localDate(at("2026-12-12T07:30:00Z"), LA)).toBe("2026-12-11");
  });
});

describe("the day-before email", () => {
  it("goes at 9 AM the day before, in the game's time zone", () => {
    expect(due([game()], "2026-12-10T16:59:00Z")).toEqual([]);
    expect(due([game()], "2026-12-10T17:00:00Z")).toEqual(["day_before 2026-12-11 g1"]);
    expect(due([game()], "2026-12-11T20:00:00Z")).toEqual(["day_before 2026-12-11 g1"]);
  });

  it("stops once the 90-minute email is due", () => {
    expect(due([game()], "2026-12-12T01:30:00Z")).toEqual(["pre_game 2026-12-11 g1"]);
  });

  it("skips a game scheduled after 9 AM the day before (Jed, Dec 6)", () => {
    const late = game({ scheduledAt: at("2026-12-10T17:01:00Z") });
    expect(due([late], "2026-12-11T12:00:00Z")).toEqual([]);
    expect(due([late], "2026-12-12T01:30:00Z")).toEqual(["pre_game 2026-12-11 g1"]);
  });

  it("puts the day's games in one email, first game first", () => {
    const early = game({ id: "g2", startsAt: at("2026-12-12T01:00:00Z") });
    expect(due([game(), early], "2026-12-10T17:00:00Z")).toEqual(["day_before 2026-12-11 g2,g1"]);
  });

  it("keeps games on different days apart", () => {
    const saturday = game({ id: "g2", startsAt: at("2026-12-13T03:00:00Z") });
    expect(due([game(), saturday], "2026-12-11T17:30:00Z")).toEqual(["day_before 2026-12-11 g1", "day_before 2026-12-12 g2"]);
  });

  it("answers to the game's own switch and the account's", () => {
    expect(due([game({ reminders: false })], "2026-12-10T17:00:00Z")).toEqual([]);
    expect(due([game()], "2026-12-10T17:00:00Z", { reminderEmails: false, recapEmails: true })).toEqual([]);
  });

  it("isn't sent for a game already started or ended", () => {
    expect(due([game({ status: "live" })], "2026-12-10T17:00:00Z")).toEqual([]);
    expect(due([game({ status: "ended" })], "2026-12-10T17:00:00Z")).toEqual([]);
  });
});

describe("the 90-minute email", () => {
  it("goes 90 minutes before the first game, until it starts", () => {
    expect(due([game()], "2026-12-12T01:29:00Z")).toEqual(["day_before 2026-12-11 g1"]);
    expect(due([game()], "2026-12-12T01:30:00Z")).toEqual(["pre_game 2026-12-11 g1"]);
    expect(due([game()], "2026-12-12T02:59:00Z")).toEqual(["pre_game 2026-12-11 g1"]);
    expect(due([game()], "2026-12-12T03:00:00Z")).toEqual([]);
  });

  it("skips a game scheduled inside 90 minutes of its start (Jed, Dec 6)", () => {
    const late = game({ scheduledAt: at("2026-12-12T01:31:00Z") });
    expect(due([late], "2026-12-12T02:00:00Z")).toEqual([]);
  });

  it("counts from the first of the day's games", () => {
    const early = game({ id: "g2", startsAt: at("2026-12-12T01:00:00Z") });
    expect(due([game(), early], "2026-12-11T23:30:00Z")).toEqual(["pre_game 2026-12-11 g2,g1"]);
  });

  it("skips the day when its first game was scheduled inside 90 minutes, even for a later game (Jed, Dec 6)", () => {
    // The 5 PM game was scheduled at 4 PM; the 7 PM game long before.
    const lateFirst = game({ id: "g2", startsAt: at("2026-12-12T01:00:00Z"), scheduledAt: at("2026-12-12T00:00:00Z") });
    for (const now of ["2026-12-11T23:30:00Z", "2026-12-12T00:30:00Z", "2026-12-12T01:30:00Z", "2026-12-12T02:30:00Z"]) {
      expect(due([game(), lateFirst], now).filter((line) => line.startsWith("pre_game"))).toEqual([]);
      // Once the first game has started, the later one still gets nothing.
      expect(due([game(), { ...lateFirst, status: "live" }], now).filter((line) => line.startsWith("pre_game"))).toEqual([]);
    }
  });

  it("goes only before the day's first game, never again before a later one", () => {
    const firstEnded = game({ id: "g2", startsAt: at("2026-12-12T00:00:00Z"), status: "ended" });
    expect(due([game(), firstEnded], "2026-12-12T01:30:00Z")).toEqual([]);
  });

  it("leaves out a game whose reminder switch is off, and a game started on the spot, when finding the first", () => {
    const offFirst = game({ id: "g2", startsAt: at("2026-12-12T00:00:00Z"), reminders: false });
    expect(due([game(), offFirst], "2026-12-12T01:30:00Z")).toEqual(["pre_game 2026-12-11 g1"]);
    const spotFirst = game({ id: "g3", startsAt: at("2026-12-12T00:00:00Z"), status: "ended", spot: true });
    expect(due([game(), spotFirst], "2026-12-12T01:30:00Z")).toEqual(["pre_game 2026-12-11 g1"]);
  });
});

describe("the recap email", () => {
  const called = game({ status: "ended", recapSaved: true });

  it("goes at 8 AM the next morning, for a day", () => {
    expect(due([called], "2026-12-12T15:59:00Z")).toEqual([]);
    expect(due([called], "2026-12-12T16:00:00Z")).toEqual(["recap 2026-12-11 g1"]);
    expect(due([called], "2026-12-13T15:59:00Z")).toEqual(["recap 2026-12-11 g1"]);
    expect(due([called], "2026-12-13T16:00:00Z")).toEqual([]);
  });

  it("is only for games called and ended with a recap saved (Jed, Dec 6)", () => {
    expect(due([game()], "2026-12-12T16:00:00Z")).toEqual([]);
    expect(due([game({ status: "ended" })], "2026-12-12T16:00:00Z")).toEqual([]);
    expect(due([game({ status: "live", recapSaved: true })], "2026-12-12T16:00:00Z")).toEqual([]);
  });

  it("answers to the account's recap switch, not the game's reminder switch", () => {
    expect(due([{ ...called, reminders: false }], "2026-12-12T16:00:00Z")).toEqual(["recap 2026-12-11 g1"]);
    expect(due([called], "2026-12-12T16:00:00Z", { reminderEmails: true, recapEmails: false })).toEqual([]);
  });

  it("goes for a game started on the spot, counted from when it started (Jed, Dec 6)", () => {
    const spot = game({ status: "ended", recapSaved: true, spot: true, scheduledAt: new Date(0) });
    expect(due([spot], "2026-12-12T16:00:00Z")).toEqual(["recap 2026-12-11 g1"]);
    expect(due([spot], "2026-12-10T17:00:00Z")).toEqual([]);
  });

  it("leaves out an account it has no switches for", () => {
    expect(dueGameEmails([called], new Map(), at("2026-12-12T16:00:00Z"))).toEqual([]);
  });
});

describe("between seasons", () => {
  const DAY = 86_400_000;
  // Noon in Chicago, Tuesday Feb 2, 2027.
  const now = at("2027-02-02T18:00:00Z");
  const ago = (days: number) => new Date(now.getTime() - days * DAY);

  function account(over: Partial<TipsAccount> = {}): TipsAccount {
    return {
      id: "o1",
      tipsEmails: true,
      sports: ["basketball"],
      timeZone: "America/Chicago",
      calledAny: true,
      lastGameAt: ago(40),
      nextGameAt: null,
      tipsSent: 0,
      lastTipAt: null,
      seasonsSent: new Set(),
      ...over,
    };
  }

  it("sends the first tip once no game is within 30 days either way", () => {
    expect(dueOffSeason(account(), now)).toEqual({ kind: "tip", key: "1", index: 0 });
    expect(dueOffSeason(account({ lastGameAt: ago(20) }), now)).toBeNull();
    expect(dueOffSeason(account({ nextGameAt: new Date(now.getTime() + 10 * DAY) }), now)).toBeNull();
  });

  it("needs a game called first, and the tips switch on", () => {
    expect(dueOffSeason(account({ calledAny: false }), now)).toBeNull();
    expect(dueOffSeason(account({ tipsEmails: false }), now)).toBeNull();
  });

  it("sends one a month at most, in order, and stops after six", () => {
    expect(dueOffSeason(account({ tipsSent: 2, lastTipAt: ago(20) }), now)).toBeNull();
    expect(dueOffSeason(account({ tipsSent: 2, lastTipAt: ago(30) }), now)).toEqual({ kind: "tip", key: "3", index: 2 });
    expect(dueOffSeason(account({ tipsSent: 6, lastTipAt: ago(90) }), now)).toBeNull();
  });

  it("only sends in the daytime where the announcer is", () => {
    expect(dueOffSeason(account(), at("2027-02-02T15:59:00Z"))).toBeNull(); // 9:59 AM in Chicago
    expect(dueOffSeason(account(), at("2027-02-02T16:00:00Z"))).not.toBeNull();
    expect(dueOffSeason(account(), at("2027-02-03T00:00:00Z"))).toBeNull(); // 6 PM
  });

  it("sends the season email two weeks before the season, for a week", () => {
    // Basketball starts Nov 24, so the email is due from Nov 10.
    const nov = (day: number) => at(`2027-11-${String(day).padStart(2, "0")}T18:00:00Z`);
    const basketball = account({ lastGameAt: at("2027-03-01T00:00:00Z") });
    expect(dueOffSeason(basketball, nov(9))).toEqual({ kind: "tip", key: "1", index: 0 });
    expect(dueOffSeason(basketball, nov(10))).toMatchObject({ kind: "season", key: "basketball-2027" });
    expect(dueOffSeason(basketball, nov(16))).toMatchObject({ kind: "season", key: "basketball-2027" });
    expect(dueOffSeason({ ...basketball, seasonsSent: new Set(["basketball-2027"]) }, nov(12))).toEqual({ kind: "tip", key: "1", index: 0 });
    expect(dueOffSeason({ ...basketball, sports: ["football"] }, nov(12))).toEqual({ kind: "tip", key: "1", index: 0 });
  });

  it("skips the season email for someone with a game in the next month", () => {
    const soon = account({ lastGameAt: at("2027-03-01T00:00:00Z"), nextGameAt: at("2027-11-20T01:00:00Z") });
    expect(dueOffSeason(soon, at("2027-11-10T18:00:00Z"))).toBeNull();
  });
});
