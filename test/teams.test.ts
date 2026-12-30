import { describe, expect, it } from "vitest";
import {
  deletedLine,
  DEFAULT_SORT,
  PAGE_COLOR,
  contrast,
  nextSort,
  readableColor,
  searchTeams,
  sortTeams,
  staleDays,
  teamDetail,
  teamName,
  updatedLabel,
  type TeamRow,
} from "@/lib/teams";

// The Teams tab's list (SPEC, Home Screen, "Teams"; lib/teams.ts). Every team is made up.

const NOW = Date.parse("2026-12-01T18:00:00Z");
const ago = (days: number) => new Date(NOW - days * 24 * 60 * 60 * 1000).toISOString();

function team(id: string, school: string, mascot: string | null, extra: Partial<TeamRow> = {}): TeamRow {
  return {
    id,
    school,
    mascot,
    sport: "football",
    season: "2026-27",
    color: null,
    roster: { has: true, at: ago(1) },
    stats: { has: false, at: null },
    schedule: { has: false, at: null },
    gamesCalled: 0,
    gamesScheduled: 0,
    live: false,
    updatedAt: ago(1),
    ...extra,
  };
}

const lakeview = team("a", "Lakeview", "Lakers", { updatedAt: ago(0), gamesCalled: 4, stats: { has: true, at: ago(0) } });
const harbor = team("b", "Harbor Point", "Pirates", { updatedAt: ago(5), gamesCalled: 9, sport: "basketball" });
const mesa = team("c", "Mesa Grande", "Coyotes", { updatedAt: ago(2), gamesCalled: 1, schedule: { has: true, at: ago(2) } });
const rows = [harbor, mesa, lakeview];

describe("the Teams list", () => {
  it("names a team with its mascot, and tells a school's teams apart by sport and season", () => {
    expect(teamName(lakeview)).toBe("Lakeview Lakers");
    expect(teamName(team("x", "Northgate", null))).toBe("Northgate");
    expect(teamDetail(harbor)).toBe("Basketball, 2026-27");
  });

  it("sorts by last updated, newest first, until a heading is chosen", () => {
    expect(sortTeams(rows, DEFAULT_SORT).map((r) => r.id)).toEqual(["a", "c", "b"]);
  });

  it("every column sorts, and the same heading again turns it around", () => {
    const byName = nextSort(DEFAULT_SORT, "name");
    expect(byName).toEqual({ key: "name", dir: "asc" });
    expect(sortTeams(rows, byName).map((r) => r.id)).toEqual(["b", "a", "c"]);
    expect(sortTeams(rows, nextSort(byName, "name")).map((r) => r.id)).toEqual(["c", "a", "b"]);
    expect(sortTeams(rows, nextSort(DEFAULT_SORT, "games")).map((r) => r.id)).toEqual(["b", "a", "c"]);
    // Yes first; the teams without it keep newest first.
    expect(sortTeams(rows, nextSort(DEFAULT_SORT, "stats")).map((r) => r.id)).toEqual(["a", "c", "b"]);
    expect(sortTeams(rows, nextSort(DEFAULT_SORT, "schedule")).map((r) => r.id)).toEqual(["c", "a", "b"]);
    expect(sortTeams(rows, nextSort(DEFAULT_SORT, "updated"))).toHaveLength(3);
  });

  it("search matches every word typed, in the name, mascot or sport, accents and case aside", () => {
    expect(searchTeams(rows, "pirates").map((r) => r.id)).toEqual(["b"]);
    expect(searchTeams(rows, "FOOT lake").map((r) => r.id)).toEqual(["a"]);
    expect(searchTeams([team("d", "Saint-Hélène", "Hawks")], "helene")).toHaveLength(1);
    expect(searchTeams(rows, "  ")).toHaveLength(3);
    expect(searchTeams(rows, "volleyball")).toEqual([]);
  });

  it("warns only about what's more than eight days old, and only about what the team has", () => {
    expect(staleDays({ has: true, at: ago(8) }, NOW)).toBeNull();
    expect(staleDays({ has: true, at: ago(9) }, NOW)).toBe(9);
    expect(staleDays({ has: false, at: ago(40) }, NOW)).toBeNull();
    expect(staleDays({ has: true, at: null }, NOW)).toBeNull();
  });

  it("says when it was last updated in words", () => {
    expect(updatedLabel(ago(0), NOW)).toBe("Today");
    expect(updatedLabel(ago(1), NOW)).toBe("Yesterday");
    expect(updatedLabel(ago(12), NOW)).toBe("12 days ago");
    expect(updatedLabel("2026-10-15T12:00:00Z", NOW)).toBe("Oct 15");
    expect(updatedLabel("2025-10-15T12:00:00Z", NOW)).toBe("Oct 15, 2025");
    // In UTC, so a server and a browser in another time zone draw the same date.
    expect(updatedLabel("2026-10-15T02:00:00Z", NOW)).toBe("Oct 15");
  });

  it("darkens a pale team color until it reads on the page, and leaves a dark one alone", () => {
    expect(readableColor("#003594")).toBe("#003594");
    const gold = readableColor("#ffd100")!;
    expect(contrast(gold, PAGE_COLOR)).toBeGreaterThanOrEqual(3);
    expect(readableColor("#ffffff")).not.toBe("#ffffff");
    expect(readableColor(null)).toBeNull();
    expect(readableColor("gold")).toBeNull();
  });
});

describe("deleting a team", () => {
  it("says so when a scheduled game will be short a team", () => {
    expect(deletedLine(mesa)).toBe("Mesa Grande Coyotes deleted.");
    expect(deletedLine({ ...mesa, gamesScheduled: 1 })).toBe("Mesa Grande Coyotes deleted. Its scheduled game will need another team.");
    expect(deletedLine({ ...mesa, gamesScheduled: 3 })).toBe("Mesa Grande Coyotes deleted. Its 3 scheduled games will need another team.");
  });
});
