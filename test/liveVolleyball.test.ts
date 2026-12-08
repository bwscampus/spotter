// @vitest-environment jsdom
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { createBoardWriter } from "@/components/live/boardWriter";
import { arrangeCourt, VolleyballCourt } from "@/components/live/layouts/VolleyballCourt";
import type { LivePlayer, LiveTeam } from "@/lib/live/board";
import { courtTracks, isLibero, volleyballChart, volleyballLabel, volleyballRoles } from "@/lib/live/volleyball";

type P = { jersey: string; position: string; starter: boolean };
const p = (jersey: string, position: string, starter = false): P => ({ jersey, position, starter });
const jerseys = (list: { jersey: string }[]) => list.map((x) => x.jersey);

describe("volleyball positions as typed in uploads", () => {
  it("reads codes, words, combos and nothing", () => {
    expect(volleyballRoles("OH")).toEqual(["OH"]);
    expect(volleyballRoles("Outside Hitter")).toEqual(["OH"]);
    expect(volleyballRoles("Middle Blocker")).toEqual(["MB"]);
    expect(volleyballRoles("Setter")).toEqual(["S"]);
    expect(volleyballRoles("opposite")).toEqual(["OPP"]);
    expect(volleyballRoles("Right Side")).toEqual(["RS"]);
    expect(volleyballRoles("Defensive Specialist")).toEqual(["DS"]);
    expect(volleyballRoles("S/OPP")).toEqual(["S", "OPP"]);
    expect(volleyballRoles("OH, DS")).toEqual(["OH", "DS"]);
    expect(volleyballRoles("Setter and Right Side")).toEqual(["S", "RS"]);
    expect(volleyballRoles("")).toEqual([]);
    expect(volleyballRoles("   ")).toEqual([]);
  });

  it("knows a libero however it's written", () => {
    for (const pos of ["L", "LIB", "Libero", "libero", "DS/L", "L/DS", "Libero, DS"]) expect(isLibero(pos), pos).toBe(true);
    for (const pos of ["", "OH", "LS", "Left Side", "DS", "MB"]) expect(isLibero(pos), pos).toBe(false);
  });

  it("labels a chip short: the whole combo when it fits, else its first role", () => {
    expect(volleyballLabel("Outside Hitter")).toBe("OH");
    expect(volleyballLabel("S/OPP")).toBe("S/OPP");
    expect(volleyballLabel("Outside Hitter/Right Side/DS")).toBe("OH");
    expect(volleyballLabel("")).toBe("");
  });
});

describe("the court, the libero and the bench", () => {
  it("puts six starters on the court in roster order as the serving order, the libero apart, the bench by number", () => {
    const team = [
      p("12", "S", true),
      p("8", "OH", true),
      p("3", "MB", true),
      p("15", "OPP", true),
      p("9", "OH", true),
      p("21", "MB", true),
      p("2", "L", true),
      p("14", "DS"),
      p("1", "OH"),
      p("00", "S"),
    ];
    const chart = volleyballChart(team);
    expect(chart.court.map((s) => [s.player.jersey, s.zone, s.col, s.row])).toEqual([
      ["12", "I", 3, 2],
      ["8", "II", 3, 1],
      ["3", "III", 2, 1],
      ["15", "IV", 1, 1],
      ["9", "V", 1, 2],
      ["21", "VI", 2, 2],
    ]);
    expect(jerseys(chart.liberos)).toEqual(["2"]);
    expect(jerseys(chart.bench)).toEqual(["00", "1", "14"]);
  });

  it("keeps a starting libero off the court and keeps two liberos together", () => {
    const team = [p("5", "Libero", true), p("6", "S", true), p("7", "OH", true), p("8", "DS/L"), p("9", "MB")];
    const chart = volleyballChart(team);
    expect(jerseys(chart.court.map((s) => s.player))).toEqual(["6", "7"]);
    expect(jerseys(chart.liberos)).toEqual(["5", "8"]);
    expect(jerseys(chart.bench)).toEqual(["9"]);
  });

  it("with no starters marked, takes the first six who aren't liberos", () => {
    const team = [p("1", ""), p("2", "L"), p("3", ""), p("4", "OH"), p("5", ""), p("6", ""), p("7", ""), p("8", "")];
    const chart = volleyballChart(team);
    expect(jerseys(chart.court.map((s) => s.player))).toEqual(["1", "3", "4", "5", "6", "7"]);
    expect(jerseys(chart.liberos)).toEqual(["2"]);
    expect(jerseys(chart.bench)).toEqual(["8"]);
  });

  it("puts a seventh starter on the bench and leaves the court short when too few are marked", () => {
    const many = Array.from({ length: 8 }, (_, i) => p(String(i + 1), "OH", true));
    const chart = volleyballChart(many);
    expect(chart.court).toHaveLength(6);
    expect(jerseys(chart.bench)).toEqual(["7", "8"]);

    const few = volleyballChart([p("4", "S", true), p("5", "OH", true), p("6", "MB")]);
    expect(few.court.map((s) => s.zone)).toEqual(["I", "II"]);
    expect(jerseys(few.bench)).toEqual(["6"]);
  });

  it("puts everyone somewhere exactly once, and copes with nobody", () => {
    const team = Array.from({ length: 15 }, (_, i) => p(String(i), i % 5 === 0 ? "L" : "", i < 4));
    const chart = volleyballChart(team);
    const all = [...chart.court.map((s) => s.player), ...chart.liberos, ...chart.bench];
    expect(all).toHaveLength(15);
    expect(new Set(all).size).toBe(15);
    expect(volleyballChart([])).toEqual({ court: [], liberos: [], bench: [] });
  });
});

describe("the court's tracks with a tile open", () => {
  it("widens the open column and heightens the open row, and is even with nothing open", () => {
    expect(courtTracks({ col: 2, row: 1 })).toEqual({
      columns: "minmax(0,1fr) minmax(0,1.6fr) minmax(0,1fr)",
      rows: "minmax(0,1.8fr) minmax(0,1fr)",
    });
    expect(courtTracks(null)).toEqual({ columns: "minmax(0,1fr) minmax(0,1fr) minmax(0,1fr)", rows: "minmax(0,1fr) minmax(0,1fr)" });
  });
});

describe("the board on the page: both faces, opened by a DOM flip, the court arranged", () => {
  const player = (id: string, position: string, starter: boolean): LivePlayer => ({
    id,
    jersey: id,
    first: "Ana",
    last: `Last${id}`,
    position,
    grade: "",
    height: "",
    weight: "",
    respelling: null,
    starter,
    facts: [],
    lead: [{ label: "K/S", value: "3.1" }],
    more: [],
  });
  const team = (side: "home" | "away", players: LivePlayer[]): LiveTeam => ({
    side,
    id: side,
    school: side,
    mascot: "",
    color: "#5b2a86",
    onColor: "#ffffff",
    textColor: "#5b2a86",
    tint: "#efeaf3",
    record: null,
    streak: null,
    numbers: [],
    coach: null,
    storylines: [],
    results: [],
    players,
  });
  const roster = ["S", "OH", "MB", "OPP", "OH", "MB", "L", "DS", "OH"].map((pos, i) => player(String(i + 1), pos, i < 7));

  function mount() {
    document.body.innerHTML = `<main>${renderToStaticMarkup(createElement(VolleyballCourt, { away: team("away", roster), home: team("home", []) }))}</main>`;
    return document.querySelector("main")!;
  }

  it("draws every player once as a tile with both faces, and says so for a team with none", () => {
    const root = mount();
    const tiles = [...root.querySelectorAll<HTMLElement>("[data-tile]")];
    expect(tiles.map((t) => t.dataset.player).sort()).toEqual(roster.map((p) => p.id).sort());
    for (const t of tiles) {
      expect(t.querySelector("[data-face=rest]")).not.toBeNull();
      expect(t.querySelector<HTMLElement>("[data-face=open]")!.hidden).toBe(true);
    }
    expect(root.textContent).toContain("No players saved");
  });

  it("widens the open court tile's column and row, and evens the court when it closes", () => {
    const root = mount();
    const court = root.querySelector<HTMLElement>("[data-court]")!;
    const writer = createBoardWriter(root, { arrange: arrangeCourt });
    // Player 2 serves second: zone II, right front (column 3, row 1).
    writer.openPlayer("2");
    expect(court.style.gridTemplateColumns).toBe("minmax(0px, 1fr) minmax(0px, 1fr) minmax(0px, 1.6fr)");
    expect(court.style.gridTemplateRows).toBe("minmax(0px, 1.8fr) minmax(0px, 1fr)");
    // A bench player opening leaves the court tile open: up to three stay open (Jed, Dec 3).
    writer.openPlayer("8");
    expect(court.style.gridTemplateColumns).toBe("minmax(0px, 1fr) minmax(0px, 1fr) minmax(0px, 1.6fr)");
    // Closing it evens the court out.
    writer.closePlayer("2");
    expect(court.style.gridTemplateColumns).toBe("");
    expect(court.style.gridTemplateRows).toBe("");
    writer.openPlayer("1");
    writer.closeAll();
    expect(court.style.gridTemplateColumns).toBe("");
  });
});
