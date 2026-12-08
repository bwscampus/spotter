import { describe, expect, it } from "vitest";
import { COMPLETED_SORT, SCHEDULED_SORT, hasPassed, matchup, nextGameSort, searchGames, sortGames, whenLabel, type GameRow } from "@/lib/games";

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
});

describe("sorting and search", () => {
  const rows = [
    game("late", "2026-12-09T01:00:00Z", { partner: true }),
    game("soon", "2026-12-04T01:00:00Z", { away: { id: "n", name: "Northgate Ravens" } }),
  ];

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
