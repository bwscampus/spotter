// @vitest-environment jsdom
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { HockeyLines } from "@/components/live/layouts/HockeyLines";
import type { LivePlayer, LiveTeam } from "@/lib/live/board";
import { type HockeyGroup, hockeyChart, hockeyKind, hockeyRoles } from "@/lib/live/hockey";

type P = { jersey: string; position: string; starter: boolean };
const p = (jersey: string, position: string, starter = false): P => ({ jersey, position, starter });
/** Each group as "id: jersey/label ..." with "-" for an empty place. */
const show = (groups: HockeyGroup<P>[]) => groups.map((g) => `${g.id}: ${g.slots.map((s) => (s ? `${s.player.jersey}/${s.label}` : "-")).join(" ")}`);
const everyone = (groups: HockeyGroup<P>[]) => groups.flatMap((g) => g.slots.flatMap((s) => (s ? [s.player] : [])));

describe("hockey positions as typed in uploads", () => {
  it("reads codes, words, combos and nothing", () => {
    expect(hockeyRoles("C")).toEqual(["C"]);
    expect(hockeyRoles("Center")).toEqual(["C"]);
    expect(hockeyRoles("Left Wing")).toEqual(["LW"]);
    expect(hockeyRoles("C/LW")).toEqual(["C", "LW"]);
    expect(hockeyRoles("Defenseman")).toEqual(["D"]);
    expect(hockeyRoles("Defence")).toEqual(["D"]);
    expect(hockeyRoles("Goaltender")).toEqual(["G"]);
    expect(hockeyRoles("W")).toEqual(["W"]);
    expect(hockeyRoles("")).toEqual([]);
    expect(hockeyKind("Forward")).toBe("F");
    expect(hockeyKind("RD")).toBe("D");
    expect(hockeyKind("Goalie")).toBe("G");
    expect(hockeyKind("")).toBeNull();
    expect(hockeyKind("Manager")).toBeNull();
  });
});

describe("the line chart", () => {
  it("fills four lines by position, three pairs and the goalies, the starting goalie first", () => {
    const team = [
      ...["C", "LW", "RW"].flatMap((pos) => [1, 2, 3, 4].map((line) => p(`${pos}${line}`, pos))),
      ...[1, 2, 3, 4, 5, 6].map((i) => p(`D${i}`, "D")),
      p("G1", "G"),
      p("G2", "G", true),
    ];
    expect(show(hockeyChart(team))).toEqual([
      "L1: LW1/LW C1/C RW1/RW",
      "L2: LW2/LW C2/C RW2/RW",
      "L3: LW3/LW C3/C RW3/RW",
      "L4: LW4/LW C4/C RW4/RW",
      "D1: D1/D D2/D",
      "D2: D3/D D4/D",
      "D3: D5/D D6/D",
      "G: G2/G1 G1/G2",
    ]);
  });

  it("puts the starters on line 1 and pair 1 whatever their positions, wings on either side", () => {
    const team = [
      p("a", "C"),
      p("b", "F", true),
      p("c", "W", true),
      p("d", "Forward", true),
      p("e", "D"),
      p("f", "LD", true),
      p("g", "Defense", true),
      p("h", "RD"),
    ];
    expect(show(hockeyChart(team))).toEqual(["L1: c/LW b/C d/RW", "L2: - a/C -", "D1: f/D g/D", "D2: e/D h/D"]);
  });

  it("places a combo by the role it names first, centers first", () => {
    const team = [p("1", "LW/C"), p("2", "C/RW"), p("3", "RW")];
    expect(show(hockeyChart(team))).toEqual(["L1: 1/LW 2/C 3/RW"]);
  });

  it("puts players with no position in empty forward places, then defense, then the extras", () => {
    const team = [...Array.from({ length: 10 }, (_, i) => p(`F${i}`, "F")), ...Array.from({ length: 12 }, (_, i) => p(`U${i}`, ""))];
    const chart = hockeyChart(team);
    expect(show(chart).slice(3)).toEqual(["L4: U0/LW F9/C U1/RW", "D1: U2/D U3/D", "D2: U4/D U5/D", "D3: U6/D U7/D", "X1: U8/ U9/ U10/ U11/"]);
  });

  it("keeps everyone past four lines and three pairs as extras, four to a row, nobody missing", () => {
    const team = [...Array.from({ length: 15 }, (_, i) => p(`F${i}`, "C")), ...Array.from({ length: 8 }, (_, i) => p(`D${i}`, "D")), p("G", "G")];
    const chart = hockeyChart(team);
    expect(show(chart).slice(-2)).toEqual(["X1: F12/C F13/C F14/C D6/D", "X2: D7/D"]);
    expect(chart.filter((g) => g.kind === "extras").every((g) => g.name === "EX")).toBe(true);
    expect(everyone(chart)).toHaveLength(team.length);
    expect(new Set(everyone(chart)).size).toBe(team.length);
  });

  it("leaves out groups nobody is in, and copes with nobody", () => {
    expect(show(hockeyChart([p("30", "Goalie")]))).toEqual(["G: 30/G1"]);
    expect(hockeyChart([])).toEqual([]);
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

describe("the line chart on the page", () => {
  it("draws every player once as a tile with both faces, and says so for a team with none", () => {
    const players = [
      ...Array.from({ length: 14 }, (_, i) => livePlayer(`f${i}`, ["C", "LW", "RW"][i % 3], i < 3)),
      ...Array.from({ length: 7 }, (_, i) => livePlayer(`d${i}`, "D", i < 2)),
      livePlayer("g1", "G", true),
      livePlayer("g2", "G", false),
      livePlayer("x", "", false),
    ];
    document.body.innerHTML = `<main>${renderToStaticMarkup(createElement(HockeyLines, { away: liveTeam("away", players), home: liveTeam("home", []) }))}</main>`;
    const root = document.querySelector("main")!;
    const tiles = checkTiles(root);
    expect(tiles.map((t) => t.dataset.player).sort()).toEqual(players.map((p) => p.id).sort());
    expect(root.querySelector("[aria-label=Extras]")).not.toBeNull();
    expect(root.textContent).toContain("No players saved");
  });
});
