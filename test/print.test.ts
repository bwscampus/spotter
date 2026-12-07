import { describe, expect, it } from "vitest";
import type { LivePlayer, LiveTeam } from "@/lib/live/board";
import { PRACTICE_BOARD, PRACTICE_STORIES } from "@/lib/practice/liveTeams";
import { boardSheets, layoutSheets, partnerColumns, PRINT_FOOTER, storiesOf, unitsOf, type PrintGame } from "@/lib/print/sheets";
import { printWhen } from "@/lib/print/when";

// Printing a game (SPEC, Print and Sharing; Jed, Dec 6): which players land on
// which sheet, the partner sheet's columns, and the date line. Every name is made up.

const BASKETBALL: PrintGame = {
  sport: "basketball",
  matchup: "Kettle Creek Comets at Ashford Glen Falcons",
  when: "Friday, December 11, 7:00 PM",
  away: PRACTICE_BOARD.away,
  home: PRACTICE_BOARD.home,
  stories: PRACTICE_STORIES,
  layout: "a",
  template: null,
};

const player = (team: string, jersey: string, position: string): LivePlayer =>
  ({ ...PRACTICE_BOARD.away.players[0], id: `${team}-${jersey}`, jersey, position }) as LivePlayer;

const footballTeam = (side: "home" | "away", key: string): LiveTeam => ({
  ...PRACTICE_BOARD[side],
  id: key,
  players: [player(key, "12", "QB"), player(key, "7", "WR"), player(key, "50", "DL"), player(key, "3", "K"), player(key, "21", "RB/LB"), player(key, "9", "")],
});

const FOOTBALL: PrintGame = {
  ...BASKETBALL,
  sport: "football",
  away: footballTeam("away", "otters"),
  home: footballTeam("home", "foxes"),
  stories: { away: [], home: [] },
};

const ids = (players: LivePlayer[]) => players.map((p) => p.id);

describe("unitsOf", () => {
  it("puts special teams and unknown positions with the offense, and a two-way player on both", () => {
    expect(unitsOf("QB")).toEqual(["offense"]);
    expect(unitsOf("LB")).toEqual(["defense"]);
    expect(unitsOf("K")).toEqual(["offense"]);
    expect(unitsOf("")).toEqual(["offense"]);
    expect(unitsOf("RB/LB")).toEqual(["offense", "defense"]);
  });
});

describe("boardSheets", () => {
  it("prints both basketball teams on one 11x17 sheet, and one team per 8.5x11 page", () => {
    const tabloid = boardSheets(BASKETBALL, "tabloid");
    expect(tabloid).toHaveLength(1);
    expect(tabloid[0].blocks.map((b) => b.team.side)).toEqual(["away", "home"]);
    expect(tabloid[0].blocks[0].players).toHaveLength(BASKETBALL.away.players.length);
    const letter = boardSheets(BASKETBALL, "letter");
    expect(letter.map((sheet) => sheet.blocks.map((b) => b.team.side))).toEqual([["away"], ["home"]]);
  });

  it("sorts each block by jersey number", () => {
    const [sheet] = boardSheets(FOOTBALL, "tabloid");
    expect(sheet.blocks[0].players.map((p) => p.jersey)).toEqual(["3", "7", "9", "12", "21"]);
  });

  it("pairs each football offense with the defense it faces on 11x17", () => {
    const sheets = boardSheets(FOOTBALL, "tabloid");
    expect(sheets.map((sheet) => sheet.blocks.map((b) => `${b.team.side} ${b.unit}`))).toEqual([
      ["away offense", "home defense"],
      ["home offense", "away defense"],
    ]);
    expect(ids(sheets[0].blocks[1].players)).toEqual(["foxes-21", "foxes-50"]);
  });

  it("prints each football team's offense, then its defense, on 8.5x11", () => {
    const sheets = boardSheets(FOOTBALL, "letter");
    expect(sheets.map((sheet) => `${sheet.blocks[0].team.side} ${sheet.blocks[0].unit}`)).toEqual([
      "away offense",
      "away defense",
      "home offense",
      "home defense",
    ]);
  });

  it("splits storylines into the team's own and each player's", () => {
    const [sheet] = boardSheets(BASKETBALL, "tabloid");
    const pinned = PRACTICE_STORIES.away;
    const block = sheet.blocks[0];
    expect(block.teamStories.length + Object.values(block.playerStories).flat().length).toBe(pinned.length);
  });
});

describe("storiesOf", () => {
  it("keeps the announcer's order within each group", () => {
    const split = storiesOf([
      { key: "a", headline: "Nine straight home wins", playerId: null },
      { key: "b", headline: "Pruitt has 15 in every game", playerId: "p1" },
      { key: "c", headline: "Best defense in the league", playerId: null },
      { key: "d", headline: "Pruitt is a senior", playerId: "p1" },
    ]);
    expect(split).toEqual({
      team: ["Nine straight home wins", "Best defense in the league"],
      byPlayer: { p1: ["Pruitt has 15 in every game", "Pruitt is a senior"] },
    });
  });
});

describe("layoutSheets", () => {
  it("prints one sheet for basketball, and one per possession for football, away first", () => {
    expect(layoutSheets(BASKETBALL)).toHaveLength(1);
    const football = layoutSheets(FOOTBALL);
    expect(football.map((sheet) => [sheet.away.id, sheet.home.id])).toEqual([
      ["otters", "foxes"],
      ["foxes", "otters"],
    ]);
  });
});

describe("partnerColumns", () => {
  it("gives both rosters by number with every pinned storyline", () => {
    const [away, home] = partnerColumns(BASKETBALL);
    expect(away.team.side).toBe("away");
    expect(home.team.side).toBe("home");
    expect(away.stories).toEqual(PRACTICE_STORIES.away.map((s) => s.headline));
    const numbers = away.players.map((p) => Number(p.jersey));
    expect(numbers).toEqual([...numbers].sort((a, b) => a - b));
  });
});

describe("printWhen", () => {
  it("gives the day and time in the game's own zone", () => {
    expect(printWhen({ startsAt: new Date("2026-12-12T01:00:00Z"), timeZone: "America/Chicago", date: "2026-12-11" })).toBe("Friday, December 11, 7:00 PM");
  });

  it("gives the date alone for a game with no start time, and nothing without a date", () => {
    expect(printWhen({ startsAt: null, timeZone: null, date: "2026-12-11" })).toBe("Friday, December 11");
    expect(printWhen({ startsAt: null, timeZone: null, date: null })).toBe("");
  });
});

it("names StatCast and its address in the footer", () => {
  expect(PRINT_FOOTER).toBe("Made with StatCast · thestatcast.com");
});
