// @vitest-environment jsdom
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { createBoardWriter } from "@/components/live/boardWriter";
import { BaseballLineup } from "@/components/live/layouts/BaseballLineup";
import type { LivePlayer, LiveTeam } from "@/lib/live/board";
import { baseballLabel, baseballRoles, battingStats, isPitcher, lineupChart, pitchingStats, statColumns } from "@/lib/live/baseball";

type P = { jersey: string; position: string; starter: boolean };
const p = (jersey: string, position: string, starter = false): P => ({ jersey, position, starter });
const jerseys = (list: { player: P }[]) => list.map((x) => x.player.jersey);
const s = (label: string, value: string) => ({ label, value });

describe("baseball positions as typed in uploads", () => {
  it("reads codes, words, combos and nothing", () => {
    expect(baseballRoles("SS")).toEqual(["SS"]);
    expect(baseballRoles("Shortstop")).toEqual(["SS"]);
    expect(baseballRoles("Catcher")).toEqual(["C"]);
    expect(baseballRoles("First Base")).toEqual(["1B"]);
    expect(baseballRoles("Center Field")).toEqual(["CF"]);
    expect(baseballRoles("Designated Hitter")).toEqual(["DH"]);
    expect(baseballRoles("P/1B")).toEqual(["P", "1B"]);
    expect(baseballRoles("RHP, OF")).toEqual(["RHP", "OF"]);
    expect(baseballRoles("Right-handed pitcher")).toEqual(["RHP"]);
    expect(baseballRoles("Utility")).toEqual(["UT"]);
    expect(baseballRoles("")).toEqual([]);
  });

  it("knows who pitches", () => {
    for (const pos of ["P", "RHP", "LHP", "SP", "RP", "Pitcher", "SS/P", "1B, RHP", "Relief Pitcher"]) expect(isPitcher(pos), pos).toBe(true);
    for (const pos of ["", "C", "SS", "PH", "UT", "OF"]) expect(isPitcher(pos), pos).toBe(false);
  });

  it("labels a bench name short", () => {
    expect(baseballLabel("Outfield")).toBe("OF");
    expect(baseballLabel("P/1B")).toBe("P/1B");
    expect(baseballLabel("Catcher/First Base/Outfield")).toBe("C");
    expect(baseballLabel("")).toBe("");
  });
});

describe("the lineup card", () => {
  const nine = ["CF", "SS", "1B", "C", "LF", "3B", "RF", "2B", "P"].map((pos, i) => p(String(i + 1), pos, true));

  it("bats the starters in roster order, lists the pitchers with the starter first, the bench by number", () => {
    const team = [...nine, p("33", "RHP"), p("18", "LHP/OF"), p("30", "OF"), p("4", "UT"), p("12", "")];
    const card = lineupChart(team);
    expect(card.order.map((o) => [o.spot, o.player.jersey, o.pos])).toEqual([
      [1, "1", "CF"],
      [2, "2", "SS"],
      [3, "3", "1B"],
      [4, "4", "C"],
      [5, "5", "LF"],
      [6, "6", "3B"],
      [7, "7", "RF"],
      [8, "8", "2B"],
      [9, "9", "P"],
    ]);
    expect(card.pitchers.map((x) => [x.player.jersey, x.label])).toEqual([
      ["9", "SP"],
      ["33", "RP"],
      ["18", "RP"],
    ]);
    expect(card.bench.map((b) => [b.player.jersey, b.pos])).toEqual([
      ["4", "UT"],
      ["12", ""],
      ["30", "OF"],
    ]);
  });

  it("puts a two-way starter in both the order and the pitchers, and nowhere else", () => {
    const team = [...nine.slice(0, 8), p("9", "Pitcher/First Base", true), p("21", "P")];
    const card = lineupChart(team);
    expect(jerseys(card.order)).toContain("9");
    expect(card.pitchers[0]).toMatchObject({ label: "SP", player: { jersey: "9" } });
    expect(jerseys(card.bench)).toEqual([]);
  });

  it("prefers a starter who mainly pitches as the SP over a starting shortstop who also pitches", () => {
    const team = [p("2", "SS/P", true), p("21", "P", true), p("30", "RHP")];
    const card = lineupChart(team);
    expect(card.pitchers.map((x) => [x.player.jersey, x.label])).toEqual([
      ["21", "SP"],
      ["2", "RP"],
      ["30", "RP"],
    ]);
  });

  it("bats nine, or ten with a DH (softball's DP too); extra starters go to the bench", () => {
    const eleven = Array.from({ length: 11 }, (_, i) => p(String(i + 1), "OF", true));
    expect(lineupChart(eleven).order).toHaveLength(9);
    expect(jerseys(lineupChart(eleven).bench)).toEqual(["10", "11"]);
    const withDh = [...eleven.slice(0, 9), p("10", "DH", true), p("11", "OF", true)];
    expect(lineupChart(withDh).order).toHaveLength(10);
    const withDp = [...eleven.slice(0, 9), p("10", "Designated Player", true), p("11", "OF", true)];
    expect(lineupChart(withDp).order).toHaveLength(10);
  });

  it("with no starters, bats the first nine who aren't only pitchers and still lists every pitcher", () => {
    const team = [p("1", "P"), ...Array.from({ length: 10 }, (_, i) => p(String(i + 2), "")), p("20", "P/OF")];
    const card = lineupChart(team);
    expect(jerseys(card.order)).toEqual(["2", "3", "4", "5", "6", "7", "8", "9", "10"]);
    expect(card.pitchers.map((x) => [x.player.jersey, x.label])).toEqual([
      ["1", "RP"],
      ["20", "RP"],
    ]);
    expect(jerseys(card.bench)).toEqual(["11"]);
  });

  it("puts everyone somewhere, and copes with a short roster and with nobody", () => {
    const team = [p("1", "C", true), p("2", "", true), p("3", "")];
    const card = lineupChart(team);
    expect(jerseys(card.order)).toEqual(["1", "2"]);
    expect(jerseys(card.bench)).toEqual(["3"]);
    expect(lineupChart([])).toEqual({ order: [], pitchers: [], bench: [] });
  });
});

describe("batting and pitching numbers, whichever line came first", () => {
  it("reads a pitcher who led with pitching and a two-way player who led with batting", () => {
    const pitcher = { lead: [s("W-L", "5-1"), s("ERA", "1.20"), s("IP", "40"), s("K", "61")], more: [s("BB", "9"), s("Bat AVG", ".250")] };
    expect(pitchingStats(pitcher).map((x) => x.label)).toEqual(["W-L", "ERA", "IP", "K"]);
    expect(battingStats(pitcher)).toEqual([s("AVG", ".250")]);

    const twoWay = { lead: [s("AVG", ".412"), s("HR", "6"), s("RBI", "30")], more: [s("OBP", ".500"), s("Pitch ERA", "2.10"), s("Pitch IP", "22.1")] };
    expect(battingStats(twoWay)).toBe(twoWay.lead);
    expect(pitchingStats(twoWay)).toEqual([s("ERA", "2.10"), s("IP", "22.1")]);

    expect(pitchingStats({ lead: [], more: [] })).toEqual([]);
    expect(battingStats({ lead: [], more: [] })).toEqual([]);
  });

  it("heads a group's columns with the labels most of it carries", () => {
    const lines = [
      [s("AVG", ".3"), s("HR", "1"), s("RBI", "4")],
      [s("AVG", ".2"), s("RBI", "2")],
      [s("AVG", ".1"), s("SB", "3")],
    ];
    expect(statColumns(lines, 2)).toEqual(["AVG", "RBI"]);
    expect(statColumns([], 3)).toEqual([]);
  });
});

const livePlayer = (
  id: string,
  position: string,
  starter: boolean,
  lead: { label: string; value: string }[] = [],
  more: { label: string; value: string }[] = [],
): LivePlayer => ({
  id,
  jersey: id,
  first: "Sam",
  last: `Last${id}`,
  position,
  grade: "",
  height: "",
  weight: "",
  respelling: null,
  starter,
  facts: [],
  lead,
  more,
});
const liveTeam = (side: "home" | "away", players: LivePlayer[]): LiveTeam => ({
  side,
  id: side,
  school: side,
  mascot: "",
  color: "#14213d",
  onColor: "#ffffff",
  textColor: "#14213d",
  tint: "#e8e9ec",
  record: null,
  streak: null,
  numbers: [],
  coach: null,
  storylines: [],
  results: [],
  players,
});
/** Every tile has both faces, the open one hidden, and no two share a key. */
function checkTiles(root: HTMLElement) {
  const tiles = [...root.querySelectorAll<HTMLElement>("[data-tile]")];
  expect(new Set(tiles.map((t) => t.dataset.tile)).size).toBe(tiles.length);
  for (const t of tiles) {
    expect(t.querySelector("[data-face=rest]")).not.toBeNull();
    expect(t.querySelector<HTMLElement>("[data-face=open]")!.hidden).toBe(true);
  }
  return tiles;
}

describe("the lineup card on the page", () => {
  it("draws a two-way starter twice under distinct keys, heads columns from the data, and opens the order's tile first", () => {
    const bat = [
      { label: "AVG", value: ".400" },
      { label: "HR", value: "3" },
    ];
    const players = [
      ...["CF", "SS", "1B", "C", "LF", "3B", "RF", "2B"].map((pos, i) => livePlayer(String(i + 1), pos, true, bat)),
      livePlayer("21", "P/1B", true, bat, [{ label: "Pitch ERA", value: "1.10" }]),
      livePlayer("33", "RHP", false, [{ label: "ERA", value: "2.50" }]),
      livePlayer("12", "OF", false),
    ];
    document.body.innerHTML = `<main>${renderToStaticMarkup(createElement(BaseballLineup, { away: liveTeam("away", players), home: liveTeam("home", []) }))}</main>`;
    const root = document.querySelector("main")!;
    const tiles = checkTiles(root);
    expect(tiles.filter((t) => t.dataset.player === "21").map((t) => t.dataset.tile)).toEqual(["away:21:bat", "away:21:pitch"]);
    expect(new Set(tiles.map((t) => t.dataset.player)).size).toBe(players.length);
    expect(root.textContent).toContain("AVG");
    expect(root.textContent).toContain("ERA");
    expect(root.textContent).toContain("1.10");
    expect(root.textContent).toContain("No players saved");
    const writer = createBoardWriter(root);
    writer.openPlayer("21");
    expect(writer.openKeys()).toEqual(["away:21:bat"]);
  });
});
