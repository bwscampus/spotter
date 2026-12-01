import { describe, expect, it } from "vitest";
import { readPronunciations, filterPlayers, filterTeams, MAX_PRONUNCIATION, needsALook, readTab, statsDate, usedIn, type TeamPlayer } from "@/lib/teams/detail";
import { statsView } from "@/lib/teams/statTables";

// =============================================================================
// The Teams screens' rules (build phase 7a): the list's search and "Needs a
// look", the team page's tabs and filters, and the stats tables. The route and
// its SQL are in test/db/teams.test.ts; the pages in e2e/teams.spec.ts.
// =============================================================================

const player = (id: string, extra: Partial<TeamPlayer> = {}): TeamPlayer => ({
  id,
  jersey: id,
  first: "Sam",
  last: `Player${id}`,
  position: null,
  grade: null,
  height: null,
  weight: null,
  pronunciations: [],
  stats: null,
  lines: [],
  statsAsOf: null,
  ...extra,
});

describe("the teams list", () => {
  const teams = [
    { school: "Valley Ridge", sport: "football" },
    { school: "Valley Ridge", sport: "basketball" },
    { school: "Harbor Prep", sport: "football" },
  ];

  it("searches the school's name in any case, and filters by sport", () => {
    expect(filterTeams(teams, "valley", "").length).toBe(2);
    expect(filterTeams(teams, "  RIDGE ", "basketball")).toEqual([{ school: "Valley Ridge", sport: "basketball" }]);
    expect(filterTeams(teams, "", "football").length).toBe(2);
    expect(filterTeams(teams, "mesa", "")).toEqual([]);
  });

  it("says OK, or what needs a look", () => {
    expect(needsALook({ missingPronunciations: 0, hasStats: true, playerCount: 40 })).toEqual([{ text: "OK", tone: "ok" }]);
    expect(needsALook({ missingPronunciations: 2, hasStats: false, playerCount: 40 })).toEqual([
      { text: "2 pronunciations", tone: "warn" },
      { text: "No stats yet", tone: "warn" },
    ]);
    expect(needsALook({ missingPronunciations: 1, hasStats: true, playerCount: 40 })[0].text).toBe("1 pronunciation");
    expect(needsALook({ missingPronunciations: 0, hasStats: false, playerCount: 0 })).toEqual([{ text: "No players", tone: "warn" }]);
  });

  it("says how many games use a team", () => {
    expect(usedIn(0)).toBe("Not used yet");
    expect(usedIn(1)).toBe("1 game");
    expect(usedIn(3)).toBe("3 games");
  });
});

describe("the team page", () => {
  it("opens on the roster, and takes only its own four tabs", () => {
    expect(readTab(undefined)).toBe("roster");
    expect(readTab("stats")).toBe("stats");
    expect(readTab("games")).toBe("games");
    expect(readTab("cards")).toBe("roster");
    expect(readTab(["stats"])).toBe("roster");
  });

  it("filters the roster to the players with no pronunciation", () => {
    const players = [player("1", { pronunciations: ["WIT-ferd"] }), player("2"), player("3", { pronunciations: [""] })];
    expect(filterPlayers(players, "missing").map((each) => each.id)).toEqual(["2", "3"]);
    expect(filterPlayers(players, "all")).toHaveLength(3);
  });

  it("reads the pronunciation box as every way to say the name, allows clearing it, and refuses one that is too long", () => {
    expect(readPronunciations("  kass-teh-YAH-no  ")).toEqual(["kass-teh-YAH-no"]);
    expect(readPronunciations("kass-teh-YAH-no,  kass-TELL-ah-no, KASS-teh-yah-no")).toEqual(["kass-teh-YAH-no", "kass-TELL-ah-no"]);
    expect(readPronunciations("")).toEqual([]);
    expect(readPronunciations(" , ")).toEqual([]);
    expect(readPronunciations("x, ".repeat(MAX_PRONUNCIATION / 3))).toEqual(["x"]);
    expect(readPronunciations("x".repeat(MAX_PRONUNCIATION + 1))).toBeNull();
    expect(readPronunciations(42)).toBeNull();
  });

  it("dates the stats by the newest 'as of' among the players", () => {
    expect(statsDate([player("1", { statsAsOf: "2026-11-20" }), player("2", { statsAsOf: "2026-11-28" }), player("3")])).toBe("2026-11-28");
    expect(statsDate([player("1")])).toBeNull();
  });
});

describe("the stats tables", () => {
  it("say there are none when nobody has a number", () => {
    expect(statsView("football", [player("1")])).toEqual({ kind: "none" });
  });

  it("give football one table per category, in the design's order, each with only the players who have a number in it", () => {
    const view = statsView("football", [
      player("55", { stats: { tkl: 61 } }),
      player("7", { stats: { pass_cmp: 142, pass_att: 221, pass_yds: 1884 } }),
      player("22", { stats: { rush_att: 146, rush_yds: 943, rush_td: 11 } }),
    ]);
    expect(view.kind).toBe("numbers");
    if (view.kind !== "numbers") return;
    expect(view.tables.map((table) => table.title)).toEqual(["Passing", "Rushing", "Defense"]);
    expect(view.tables[1].rows.map((row) => row.id)).toEqual(["22"]);
    expect(view.tables[0].columns.map((column) => column.key)).toEqual(["pass_cmp", "pass_att", "pass_yds"]);
  });

  it("give basketball one table, with only the columns somebody has", () => {
    const view = statsView("basketball", [player("5", { stats: { pts: 16.9 } }), player("13", { stats: { pts: 12.3, reb: 8.9 } })]);
    expect(view.kind === "numbers" && view.tables).toHaveLength(1);
    expect(view.kind === "numbers" && view.tables[0].columns.map((column) => column.key)).toEqual(["pts", "reb"]);
  });

  it("keep another sport's stat lines as they were read", () => {
    expect(statsView("baseball", [player("9", { lines: [".342 AVG, 4 HR"] }), player("2")])).toEqual({ kind: "lines", rows: [player("9", { lines: [".342 AVG, 4 HR"] })] });
  });
});
