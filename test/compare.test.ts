import { describe, expect, it } from "vitest";
import { FAKE_SPORTS, fakeGame } from "@/app/dev/styleguide/fakeGames";
import { teamNames, type LivePlayer, type LiveTeam } from "@/lib/live/board";
import { alone, compared, hasMatchup, quarters } from "@/lib/live/prep/compare";
import { ownBoxes } from "@/lib/live/prep/ownBoxes";
import { teamTotals } from "@/lib/live/prep/stats";
import type { TeamCard } from "@/lib/yourBoard/contents";

// Jed, Dec 30: "the score by quarter and comparison on stats you know. Not just
// straight rosters."

const card = (kind: TeamCard["kind"], title: string, rest: Partial<TeamCard> = {}): TeamCard => ({ kind, title, side: null, lines: [], table: null, ...rest });
const stats = (rows: [string, string][]) => card("stats", "Team stats", { table: { cols: [], rows } });
const byQuarter = (cols: string[], rows: string[][]) => card("quarters", "Score by quarter", { table: { cols, rows } });
const bare = (side: "away" | "home", cards: TeamCard[] = [], more: Partial<LiveTeam> = {}): LiveTeam => ({
  ...fakeGame("football")[side],
  record: null,
  streak: null,
  coach: null,
  numbers: [],
  results: [],
  players: [],
  cards,
  ...more,
});
const season = (...lines: string[][]) => lines.map((own) => ({ season: own }) as Pick<LivePlayer, "season">);

describe("the two teams compared", () => {
  it.each(FAKE_SPORTS)("%s: has rows, never the header's own numbers, and nothing twice", (sport) => {
    const { away, home } = fakeGame(sport);
    const { rows, added } = compared(away, home, sport);
    const labels = [...rows, ...added].map((row) => row.label);
    expect(rows.length).toBeGreaterThan(1);
    expect(labels.filter((label) => ["Record", "League", "Streak"].includes(label))).toEqual([]);
    expect(new Set(labels.map((label) => label.toLowerCase())).size).toBe(labels.length);
    for (const row of [...rows, ...added]) expect([row.away, row.home].every(Boolean)).toBe(true);
  });

  it("puts scoring first", () => {
    const { away, home } = fakeGame("football");
    expect(compared(away, home, "football").rows[0].label).toBe("Points a game");
  });

  it("only compares what both teams have", () => {
    const away = bare("away", [
      stats([
        ["Total yards", "412"],
        ["Rushing", "188"],
        ["Passing", "223"],
        ["Sacks", "9"],
      ]),
    ]);
    const home = bare("home", [
      stats([
        ["Total yards", "368"],
        ["Rushing", "201"],
        ["Passing", "167"],
      ]),
    ]);
    expect(compared(away, home, "football").rows).toEqual([
      { label: "Total yards", away: "412", home: "368" },
      { label: "Rushing", away: "188", home: "201" },
      { label: "Passing", away: "223", home: "167" },
    ]);
  });

  it("compares even one shared number, never one only a team has, which stays on its header (spec review, Dec 30)", () => {
    const away = bare("away", [stats([["Total yards", "412"]])], { numbers: [{ label: "PPG", value: "31.2" }] });
    const home = bare("home", [stats([["Total yards", "368"]])]);
    expect(compared(away, home, "football").rows).toEqual([{ label: "Total yards", away: "412", home: "368" }]);
    expect(alone(away, home)).toEqual(["31.2 PPG"]);
    expect(alone(home, away)).toEqual([]);
  });

  it("prints a box too long for the screen (spec review, Dec 30)", () => {
    const long = "Won the last nine meetings in this building by an average of twenty-one points, the longest run either school has had in the series.";
    const [away, home] = [bare("away", [card("notes", "Team notes", { lines: [long] })]), bare("home")];
    const both = compared(away, home, "football");
    expect(ownBoxes(away, "football", null, both)).toEqual([]);
    expect(ownBoxes(away, "football", null, both, true).map((box) => box.lines)).toEqual([[long]]);
  });

  it("is nothing at all when we know nothing", () => {
    expect(hasMatchup(bare("away"), bare("home"), "football")).toBe(false);
  });
});

describe("a team's totals from its players", () => {
  it("adds up counts and works out a rate from them", () => {
    expect(teamTotals(season(["BLK 3, STL 2, G 4"]), "basketball")).toEqual([]);
    expect(teamTotals(season(["PTS 100, FGM 40, FGA 80"], ["PTS 20, FGM 10, FGA 20"]), "basketball")).toContainEqual(["FG%", "50.0"]);
  });

  it("leaves out a rate when a player's attempts are missing, and a total nobody has", () => {
    const out = teamTotals(season(["PTS 100, FGM 40, FGA 80"], ["PTS 20, FGM 10"]), "basketball");
    expect(out.map(([label]) => label)).not.toContain("FG%");
    expect(teamTotals([], "football")).toEqual([]);
  });
});

describe("the score by quarter", () => {
  const COLS = ["", "1", "2", "3", "4"];

  it("puts both teams under one row of headings, each named by its school", () => {
    const away = bare(
      "away",
      [
        byQuarter(COLS, [
          ["Us", "82", "104", "67", "71"],
          ["Opp", "31", "48", "39", "42"],
        ]),
      ],
      { school: "Lincoln" },
    );
    const home = bare(
      "home",
      [
        byQuarter(COLS, [
          ["VHS", "64", "88", "59", "77"],
          ["Opponents", "38", "41", "52", "45"],
        ]),
      ],
      { school: "Valley" },
    );
    const out = quarters(away, home, "football");
    expect(out).toHaveLength(1);
    expect(out[0].cols).toEqual(["1", "2", "3", "4"]);
    expect(out[0].rows.map((row) => [row.side, row.label, row.cells[0]])).toEqual([
      ["away", "Lincoln", "82"],
      ["away", "Opponents", "31"],
      ["home", "Valley", "64"],
      ["home", "Opponents", "38"],
    ]);
  });

  it("keeps two tables when one team's has overtime, and is empty with no file that had it", () => {
    const away = bare("away", [byQuarter(COLS, [["Us", "1", "2", "3", "4"]])]);
    const home = bare("home", [byQuarter([...COLS, "OT"], [["Us", "1", "2", "3", "4", "5"]])]);
    expect(quarters(away, home, "football")).toHaveLength(2);
    expect(quarters(bare("away"), bare("home"), "football")).toEqual([]);
  });
});

describe("a team's own boxes from its files", () => {
  const nothing = { rows: [], added: [] };

  it("leaves the coach's box to their card on screen, and has it on paper (Jed, Jan 2: only when their name is said)", () => {
    const team = bare("away", [card("coach", "Head coach", { lines: ["Three state titles"] })]);
    expect(ownBoxes(team, "football", null, nothing)).toEqual([]);
    expect(ownBoxes(team, "football", null, nothing, true).map((box) => box.lines)).toEqual([["Three state titles"]]);
  });

  it("shows notes, and never the score by quarter, which has a table of its own", () => {
    const team = bare("away", [card("notes", "Team notes", { lines: ["Scored first in 7 of 9"] }), byQuarter(["", "1"], [["Us", "82"]])]);
    expect(ownBoxes(team, "football", null, nothing).map((box) => box.title)).toEqual(["Team notes"]);
  });

  it("leaves out a number the matchup or the header already says", () => {
    const team = bare(
      "away",
      [
        stats([
          ["Total yards", "412"],
          ["Record", "8-1"],
          ["Sacks", "9"],
        ]),
      ],
      { record: "8-1" },
    );
    const [box] = ownBoxes(team, "football", null, { rows: [{ label: "Total yards", away: "412", home: "368" }], added: [] });
    expect(box.rows).toEqual([["Sacks", "9"]]);
  });
});

describe("a team's name in the top bar", () => {
  it("has shorter whole ones to use, never a cut one (Jed, Dec 30)", () => {
    expect(teamNames({ school: "Ashford Glen", mascot: "Falcons" })).toEqual(["Ashford Glen Falcons", "Ashford Glen", "AG Falcons"]);
    expect(teamNames({ school: "Westview", mascot: "" })).toEqual(["Westview"]);
  });
});
