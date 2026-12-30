import { describe, expect, it } from "vitest";
import {
  COMPLETED_SORT,
  SCHEDULED_SORT,
  hasPassed,
  homeGames,
  isGameDay,
  matchup,
  nextGameSort,
  searchGames,
  sortGames,
  startQuestion,
  whenLabel,
  type GameRow,
} from "@/lib/games";

// Every name here is made up.
const game = (id: string, startsAt: string | null, extra: Partial<GameRow> = {}): GameRow => ({
  id,
  kind: "scheduled",
  startsAt,
  gameDate: null,
  home: { id: "h", name: "Harbor Point Mariners" },
  away: { id: "a", name: "Linden Grove Lions" },
  neutral: false,
  partner: false,
  reminders: true,
  finalScore: null,
  ...extra,
});

describe("matchup", () => {
  it("reads away at home, or vs. at a neutral site (Jed, Dec 2)", () => {
    expect(matchup(game("1", null))).toBe("Linden Grove Lions at Harbor Point Mariners");
    expect(matchup(game("1", null, { neutral: true }))).toBe("Harbor Point Mariners vs. Linden Grove Lions");
  });
});

describe("whenLabel", () => {
  it("says the day and time in the given zone", () => {
    expect(whenLabel(game("1", "2026-12-05T01:00:00Z"), "America/Chicago")).toBe("Fri, Dec 4, 7:00 PM");
  });

  it("says the date alone when there's no start time", () => {
    expect(whenLabel(game("1", null, { gameDate: "2026-11-26" }), "America/Chicago")).toBe("Thu, Nov 26");
  });
});

describe("hasPassed", () => {
  const now = Date.parse("2026-12-02T12:00:00Z");
  it("is true only for a scheduled game whose start has gone by", () => {
    expect(hasPassed(game("1", "2026-12-01T12:00:00Z"), now)).toBe(true);
    expect(hasPassed(game("1", "2026-12-03T12:00:00Z"), now)).toBe(false);
    expect(hasPassed(game("1", "2026-12-01T12:00:00Z", { kind: "completed" }), now)).toBe(false);
  });

  it("isn't true yet for a game that's only running late (Jed, Dec 30)", () => {
    expect(hasPassed(game("1", "2026-12-02T09:00:00Z"), now)).toBe(false);
    expect(hasPassed(game("1", "2026-12-02T00:00:00Z"), now)).toBe(true);
  });
});

describe("starting a game (Jed, Dec 30)", () => {
  const ZONE = "America/Chicago";
  // Friday, Dec 4, 6 PM in Chicago.
  const now = Date.parse("2026-12-05T00:00:00Z");
  const asks = (startsAt: string | null, at = now) => startQuestion(game("1", startsAt), at, ZONE);

  it("just starts on game day, and for a game with no start time", () => {
    expect(isGameDay(game("1", "2026-12-05T01:00:00Z"), now, ZONE)).toBe(true);
    expect(asks("2026-12-05T01:00:00Z")).toBeNull();
    expect(asks(null)).toBeNull();
    // A 10 PM game started after midnight.
    expect(asks("2026-12-05T04:00:00Z", Date.parse("2026-12-05T06:30:00Z"))).toBeNull();
  });

  it("asks first on any other day, by its name", () => {
    expect(asks("2026-12-06T01:00:00Z")).toBe("This game is tomorrow. Start it now?");
    expect(asks("2026-12-09T01:00:00Z")).toBe("This game is Tuesday. Start it now?");
    expect(asks("2027-01-04T01:00:00Z")).toBe("This game is Sun, Jan 3. Start it now?");
    expect(asks("2026-12-03T18:00:00Z")).toBe("This game was yesterday. Start it now?");
  });
});

describe("homeGames (Jed, Dec 30)", () => {
  const now = Date.parse("2026-12-05T02:00:00Z");
  it("keeps tonight's game after its start time, and shows live ones first", () => {
    const rows = [
      game("next", "2026-12-09T01:00:00Z"),
      game("tonight", "2026-12-05T01:00:00Z"),
      game("gone", "2026-12-01T01:00:00Z"),
      game("on", "2026-12-05T00:00:00Z", { kind: "live" }),
      game("done", "2026-12-02T00:00:00Z", { kind: "completed" }),
    ];
    const { live, next } = homeGames(rows, now);
    expect(live.map((g) => g.id)).toEqual(["on"]);
    expect(next.map((g) => g.id)).toEqual(["tonight", "next"]);
  });
});

describe("sorting and search", () => {
  const rows = [game("late", "2026-12-09T01:00:00Z", { partner: true }), game("soon", "2026-12-04T01:00:00Z", { away: { id: "n", name: "Northgate Ravens" } })];

  it("puts scheduled games soonest first and completed newest first", () => {
    expect(sortGames(rows, SCHEDULED_SORT).map((g) => g.id)).toEqual(["soon", "late"]);
    expect(sortGames(rows, COMPLETED_SORT).map((g) => g.id)).toEqual(["late", "soon"]);
  });

  it("flips a column clicked twice, and starts Partner with the Ys", () => {
    expect(nextGameSort(SCHEDULED_SORT, "when")).toEqual({ key: "when", dir: "desc" });
    expect(sortGames(rows, nextGameSort(SCHEDULED_SORT, "partner"))[0].id).toBe("late");
  });

  it("finds games by team or date, accents and case ignored", () => {
    expect(searchGames(rows, "ravens", "America/Chicago").map((g) => g.id)).toEqual(["soon"]);
    expect(searchGames(rows, "dec 8", "America/Chicago").map((g) => g.id)).toEqual(["late"]);
    expect(searchGames(rows, "", "America/Chicago")).toHaveLength(2);
  });
});
