// @vitest-environment jsdom
import { act, createElement } from "react";
import { createRoot } from "react-dom/client";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { createBoardWriter } from "@/components/live/boardWriter";
import { arrangeFormation, FootballFormation } from "@/components/live/layouts/FootballFormation";
import { FootballRows } from "@/components/live/layouts/FootballRows";
import { FootballUnits } from "@/components/live/layouts/FootballUnits";
import type { LivePlayer, LiveTeam } from "@/lib/live/board";
import { DEFENSE_SPOTS, footballRoles, formation, OFFENSE_SPOTS, openSpan, twoDeep, unitBoxes, unplaced } from "@/lib/live/football";

type P = { id: string; position: string; starter: boolean };
let n = 0;
const p = (position: string, starter = true, id = `p${++n}`): P => ({ id, position, starter });
const ids = (list: { player: P }[]) => list.map((x) => x.player.id);
const groups = (position: string) => footballRoles(position).map((r) => r.group);
const labels = (position: string) => footballRoles(position).map((r) => r.label);

describe("reading a football position (free text from uploads)", () => {
  it("reads the short codes into groups and labels", () => {
    expect(groups("QB")).toEqual(["QB"]);
    expect(groups("rb")).toEqual(["RB"]);
    expect(footballRoles("OT")).toEqual([{ group: "OL", label: "T", unit: "offense" }]);
    expect(footballRoles("C")).toEqual([{ group: "OL", label: "C", unit: "offense" }]);
    expect(footballRoles("H")).toEqual([{ group: "TE", label: "H", unit: "offense" }]);
    expect(groups("H-Back")).toEqual(["TE"]);
    expect(labels("G")).toEqual(["G"]);
    expect(groups("DE")).toEqual(["DL"]);
    expect(labels("NT")).toEqual(["NT"]);
    expect(labels("MLB")).toEqual(["MLB"]);
    expect(groups("CB")).toEqual(["DB"]);
    expect(labels("FS")).toEqual(["FS"]);
    expect(labels("S")).toEqual(["S"]);
    expect(footballRoles("K")).toEqual([{ group: "K", label: "K", unit: "special" }]);
    expect(groups("P")).toEqual(["P"]);
    expect(groups("LS")).toEqual(["LS"]);
  });

  it("reads two-way and multi-role combos in the order written, whatever the separator", () => {
    expect(groups("WR/DB")).toEqual(["WR", "DB"]);
    expect(groups("RB/LB")).toEqual(["RB", "LB"]);
    expect(footballRoles("QB/S")).toEqual([
      { group: "QB", label: "QB", unit: "offense" },
      { group: "DB", label: "S", unit: "defense" },
    ]);
    expect(groups("RB-LB")).toEqual(["RB", "LB"]);
    expect(groups("WR, DB")).toEqual(["WR", "DB"]);
    expect(groups("TE & DE")).toEqual(["TE", "DL"]);
    expect(groups("OL and DL")).toEqual(["OL", "DL"]);
    expect(groups("WR DB")).toEqual(["WR", "DB"]);
    expect(groups("K/P")).toEqual(["K", "P"]);
    expect(groups("DE/OLB")).toEqual(["DL", "LB"]);
  });

  it("reads spelled-out words and phrases", () => {
    expect(labels("Quarterback")).toEqual(["QB"]);
    expect(labels("Linebacker")).toEqual(["LB"]);
    expect(labels("Outside Linebacker")).toEqual(["OLB"]);
    expect(labels("Running Back")).toEqual(["RB"]);
    expect(labels("Wide Receiver")).toEqual(["WR"]);
    expect(labels("Tight End")).toEqual(["TE"]);
    expect(labels("Offensive Lineman")).toEqual(["OL"]);
    expect(labels("O-Line")).toEqual(["OL"]);
    expect(labels("D-Line")).toEqual(["DL"]);
    expect(labels("Defensive End")).toEqual(["DE"]);
    expect(labels("Nose Tackle")).toEqual(["NT"]);
    expect(labels("Center")).toEqual(["C"]);
    expect(labels("Cornerback")).toEqual(["CB"]);
    expect(labels("Free Safety")).toEqual(["FS"]);
    expect(labels("Safety")).toEqual(["S"]);
    expect(labels("Kicker")).toEqual(["K"]);
    expect(labels("Punter")).toEqual(["P"]);
    expect(labels("Long Snapper")).toEqual(["LS"]);
    expect(labels("Quarterback/Safety")).toEqual(["QB", "S"]);
    expect(labels("Q.B.")).toEqual(["QB"]);
    expect(labels("WR1")).toEqual(["WR"]);
    expect(labels("Linebackers")).toEqual(["LB"]);
    expect(labels("Starting Quarterback")).toEqual(["QB"]);
  });

  it("reads a high-school lineman as both lines", () => {
    expect(groups("Lineman")).toEqual(["OL", "DL"]);
  });

  it("names no role for an athlete, an empty position or anything it doesn't know", () => {
    expect(footballRoles("ATH")).toEqual([]);
    expect(footballRoles("Athlete")).toEqual([]);
    expect(footballRoles("")).toEqual([]);
    expect(footballRoles("   ")).toEqual([]);
    expect(footballRoles(null)).toEqual([]);
    expect(footballRoles("Manager")).toEqual([]);
  });

  it("keeps one role a group, the first written", () => {
    expect(footballRoles("WR/Slot")).toEqual([{ group: "WR", label: "WR", unit: "offense" }]);
    expect(groups("OT/DT")).toEqual(["OL", "DL"]);
  });
});

describe("unit boxes, two-deep", () => {
  it("puts starters first, then the rest, by the box's group order and then roster order", () => {
    const rb2 = p("RB", false, "rb2");
    const qb1 = p("QB", true, "qb1");
    const rb1 = p("RB", true, "rb1");
    const qb2 = p("QB", false, "qb2");
    expect(ids(twoDeep([rb2, qb1, rb1, qb2], ["QB", "RB"]))).toEqual(["qb1", "rb1", "qb2", "rb2"]);
  });

  it("shows a two-way player in both units, by the first role in each", () => {
    const team = [p("WR/DB", true, "two"), p("WR/TE", true, "wrte")];
    expect(ids(twoDeep(team, ["WR"]))).toEqual(["two", "wrte"]);
    expect(ids(twoDeep(team, ["DB"]))).toEqual(["two"]);
    // On offense a WR/TE is a receiver only, so the TE box doesn't draw him again.
    expect(ids(twoDeep(team, ["TE", "K", "P", "LS"]))).toEqual([]);
  });

  it("puts a player in a special-teams box as well as their unit box, once a box", () => {
    const team = [p("QB/K", true, "qbk"), p("K/P", true, "kp")];
    expect(ids(twoDeep(team, ["QB", "RB"]))).toEqual(["qbk"]);
    const kp = twoDeep(team, ["TE", "K", "P", "LS"]);
    expect(ids(kp)).toEqual(["qbk", "kp"]);
    expect(kp.map((x) => x.label)).toEqual(["K", "K"]);
  });

  it("puts anyone with no role in Others, starters first, with what was written as the label", () => {
    const team = [p("ATH", false, "a"), p("QB", true, "q"), p("", true, "b"), p("Manager", false, "c")];
    const others = unplaced(team);
    expect(ids(others)).toEqual(["b", "a", "c"]);
    expect(others.map((x) => x.label)).toEqual(["", "ATH", "Manager"]);
  });

  it("lays out a full roster as Jed's board: OL, QB/RB and WR, TE K/P", () => {
    const team = [...["LT", "LG", "C", "RG", "RT"].map((pos) => p(pos)), p("OL", false), p("QB"), p("RB"), p("WR"), p("WR"), p("TE"), p("K"), p("P"), p("DE")];
    const rows = unitBoxes(team, "offense");
    expect(rows.map((r) => r.boxes.map((b) => b.name))).toEqual([["OL"], ["QB/RB", "WR"], ["TE K/P"]]);
    expect(rows.map((r) => r.weight)).toEqual([2, 2.4, 1.2]);
    expect(rows[0].boxes[0].players).toHaveLength(6);
    // 10 chip rows shared by weight 2 : 2.4 : 1.2.
    expect(rows.map((r) => r.boxes.map((b) => b.cap))).toEqual([[8], [6, 6], [4]]);
    expect(unitBoxes(team, "defense").map((r) => r.boxes.map((b) => b.name))).toEqual([["DL"]]);
  });

  it("leaves out empty boxes, lets the neighbour take the row, and adds Others only when someone needs it", () => {
    const rows = unitBoxes([p("QB"), p("ATH")], "offense");
    expect(rows.map((r) => r.boxes.map((b) => [b.name, b.span, b.cols]))).toEqual([[["QB/RB", 4, 4]], [["Others", 4, 4]]]);
  });

  it("gives a roster with no positions one Others box holding everyone", () => {
    const team = Array.from({ length: 30 }, () => p("", false));
    const rows = unitBoxes(team, "offense");
    expect(rows).toHaveLength(1);
    expect(rows[0].boxes[0].name).toBe("Others");
    expect(rows[0].boxes[0].players).toHaveLength(30);
    expect(rows[0].boxes[0].cap).toBe(32);
  });

  it("draws nothing for a team with no players", () => {
    expect(unitBoxes([], "offense")).toEqual([]);
    expect(unitBoxes([], "defense")).toEqual([]);
  });
});

describe("the formation, eleven a side", () => {
  const at = (field: { player: P; spot: { key: string } }[]) => Object.fromEntries(field.map((f) => [f.spot.key, f.player.id]));

  it("has eleven spots a side, in eight columns, none sharing a place", () => {
    for (const spots of [OFFENSE_SPOTS, DEFENSE_SPOTS]) {
      expect(spots).toHaveLength(11);
      const places = spots.map((s) => `${s.depth}:${s.col}`);
      expect(new Set(places).size).toBe(11);
      expect(spots.every((s) => s.col >= 1 && s.col <= 8)).toBe(true);
    }
  });

  it("places a full offense: specific labels claim their spots, the rest fill in roster order", () => {
    const team = [
      p("OL", true, "ol1"),
      p("C", true, "c"),
      p("OL", true, "ol2"),
      p("OL", true, "ol3"),
      p("OL", true, "ol4"),
      p("QB", true, "qb"),
      p("RB", true, "rb"),
      p("WR", true, "wr1"),
      p("WR", true, "wr2"),
      p("Slot", true, "slot"),
      p("TE", true, "te"),
      p("QB", false, "qb2"),
      p("K", true, "k"),
      p("LB", true, "lb"),
      p("ATH", false, "ath"),
    ];
    const { field, strip } = formation(team, "offense");
    expect(at(field)).toEqual({ LT: "ol1", LG: "ol2", C: "c", RG: "ol3", RT: "ol4", QB: "qb", RB: "rb", X: "wr1", Z: "wr2", TE: "te", H: "slot" });
    // The unit's backups, then the kickers, then everyone else.
    expect(ids(strip)).toEqual(["qb2", "k", "lb", "ath"]);
    expect(strip.map((s) => s.label)).toEqual(["QB", "K", "LB", "ATH"]);
  });

  it("places a defense's specific labels: ends, tackles, backers, corners and safeties", () => {
    const team = [
      p("SS", true, "ss"),
      p("FS", true, "fs"),
      p("CB", true, "cb1"),
      p("CB", true, "cb2"),
      p("NT", true, "nt"),
      p("DE", true, "de1"),
      p("DT", true, "dt"),
      p("DE", true, "de2"),
      p("OLB", true, "olb1"),
      p("MLB", true, "mlb"),
      p("OLB", true, "olb2"),
    ];
    expect(at(formation(team, "defense").field)).toEqual({
      DE1: "de1",
      DT1: "dt",
      DT2: "nt",
      DE2: "de2",
      WLB: "olb1",
      MLB: "mlb",
      SLB: "olb2",
      CB1: "cb1",
      FS: "fs",
      SS: "ss",
      CB2: "cb2",
    });
  });

  it("gives a spot to the closest label first: an FS at free safety before a plain S, who takes strong safety", () => {
    const team = [p("S", true, "s"), p("FS", true, "fs")];
    expect(at(formation(team, "defense").field)).toEqual({ FS: "fs", SS: "s" });
  });

  it("flexes starters into spots their group doesn't fill: a second tight end at the slot, a fourth backer at end, a nickel back at a backer", () => {
    const offense = [p("WR", true, "wr1"), p("WR", true, "wr2"), p("TE", true, "te1"), p("TE", true, "te2")];
    expect(at(formation(offense, "offense").field)).toMatchObject({ X: "wr1", Z: "wr2", TE: "te1", H: "te2" });
    const threeFour = [p("DL", true, "d1"), p("DL", true, "d2"), p("DL", true, "d3"), ...["l1", "l2", "l3", "l4"].map((id) => p("LB", true, id))];
    expect(at(formation(threeFour, "defense").field)).toEqual({ DE1: "d1", DT1: "d2", DT2: "d3", WLB: "l1", MLB: "l2", SLB: "l3", DE2: "l4" });
    const nickel = [p("LB", true, "l1"), p("LB", true, "l2"), ...["b1", "b2", "b3", "b4", "b5"].map((id) => p("DB", true, id))];
    expect(at(formation(nickel, "defense").field)).toMatchObject({ WLB: "l1", MLB: "l2", SLB: "b5", CB1: "b1", FS: "b2", SS: "b3", CB2: "b4" });
  });

  it("with no starters marked, falls back to roster order", () => {
    const team = [p("QB", false, "qb1"), p("QB", false, "qb2"), p("RB", false, "rb1"), p("OL", false, "o1"), p("OL", false, "o2")];
    const { field, strip } = formation(team, "offense");
    expect(at(field)).toEqual({ LT: "o1", LG: "o2", QB: "qb1", RB: "rb1" });
    expect(ids(strip)).toEqual(["qb2"]);
  });

  it("fills spots starters leave empty with backups, starters always first", () => {
    const team = [p("OL", false, "backup"), p("OL", true, "starter")];
    expect(at(formation(team, "offense").field)).toEqual({ LT: "starter", LG: "backup" });
  });

  it("sends starters beyond the spots to the strip, ahead of the backups", () => {
    const team = [...Array.from({ length: 7 }, (_, i) => p("OL", true, `o${i}`)), p("OL", false, "b")];
    const { field, strip } = formation(team, "offense");
    expect(field).toHaveLength(5);
    expect(ids(strip)).toEqual(["o5", "o6", "b"]);
  });

  it("puts a two-way starter on both sides, and everyone on the team somewhere", () => {
    const team = [p("WR/DB", true, "two"), p("ATH", true, "ath"), p("", false, "blank"), p("K", true, "k")];
    const o = formation(team, "offense");
    const d = formation(team, "defense");
    expect(at(o.field)).toEqual({ X: "two" });
    expect(at(d.field)).toEqual({ CB1: "two" });
    expect(ids(o.strip)).toEqual(["k", "ath", "blank"]);
    for (const side of [o, d]) expect([...ids(side.field), ...ids(side.strip)].sort()).toEqual(["ath", "blank", "k", "two"]);
  });

  it("puts a team with no positions all in the strip", () => {
    const team = [p("", true, "a"), p("", false, "b")];
    const { field, strip } = formation(team, "defense");
    expect(field).toEqual([]);
    expect(ids(strip)).toEqual(["a", "b"]);
  });
});

describe("an open formation spot spreads into empty neighbours", () => {
  it("spreads both ways, nearest first, the left on a tie", () => {
    expect(openSpan(4, new Set([4]))).toEqual([3, 5]);
    expect(openSpan(2, new Set([2, 4]))).toEqual([1, 3]);
  });

  it("spreads one way when the other is taken or the edge", () => {
    expect(openSpan(4, new Set([3, 4]))).toEqual([4, 6]);
    expect(openSpan(1, new Set([1]))).toEqual([1, 3]);
    expect(openSpan(8, new Set([8]))).toEqual([6, 8]);
  });

  it("stays in its column when both neighbours are taken (the line), so its column widens instead", () => {
    expect(openSpan(4, new Set([1, 2, 3, 4, 5, 6, 7, 8]))).toEqual([4, 4]);
    // The mock's slot receiver at H: the QB two over doesn't block it.
    expect(openSpan(2, new Set([2, 4]))).toEqual([1, 3]);
  });
});

// -----------------------------------------------------------------------------
// The three boards on the page
// -----------------------------------------------------------------------------

const livePlayer = (id: string, position: string, starter = true): LivePlayer => ({
  id,
  jersey: id.replace(/\D/g, "") || "–",
  first: "Sam",
  last: `Last${id}`,
  position,
  grade: "",
  height: "",
  weight: "",
  respelling: null,
  starter,
  facts: [],
  lead: [{ label: "YDS", value: "100" }],
  more: [],
});
const liveTeam = (side: "home" | "away", mascot: string, players: LivePlayer[]): LiveTeam => ({
  side,
  id: side,
  school: side,
  mascot,
  color: "#14213d",
  onColor: "#ffffff",
  textColor: "#14213d",
  tint: "#e8e9ec",
  record: "5-1",
  streak: null,
  numbers: [{ label: "PPG", value: "30.1" }],
  coach: null,
  storylines: [],
  results: [],
  players,
});
/** A full two-deep team: eleven starters a side, backups, a two-way player, specialists and two with no position. */
const roster = (prefix: string): LivePlayer[] => [
  ...["LT", "LG", "C", "RG", "RT"].map((pos, i) => livePlayer(`${prefix}${50 + i}`, pos)),
  livePlayer(`${prefix}60`, "OL", false),
  livePlayer(`${prefix}7`, "QB"),
  livePlayer(`${prefix}12`, "QB", false),
  livePlayer(`${prefix}22`, "RB/S"),
  livePlayer(`${prefix}1`, "WR"),
  livePlayer(`${prefix}4`, "WR"),
  livePlayer(`${prefix}11`, "Slot"),
  livePlayer(`${prefix}88`, "TE"),
  ...["DE", "DT", "DT", "DE"].map((pos, i) => livePlayer(`${prefix}${90 + i}`, pos)),
  ...["OLB", "MLB", "OLB"].map((pos, i) => livePlayer(`${prefix}${40 + i}`, pos)),
  livePlayer(`${prefix}21`, "CB"),
  livePlayer(`${prefix}24`, "CB"),
  livePlayer(`${prefix}2`, "FS"),
  livePlayer(`${prefix}26`, "DB", false),
  livePlayer(`${prefix}39`, "K"),
  livePlayer(`${prefix}3`, "ATH", false),
  livePlayer(`${prefix}9`, "", false),
];
const away = liveTeam("away", "Otters", roster("a"));
const home = liveTeam("home", "Foxes", roster("h"));
const ids2 = (team: LiveTeam) => team.players.map((x) => x.id).sort();

/** Every tile has both faces, the open one hidden, and no two share a key. */
function checkTiles(root: ParentNode) {
  const tiles = [...root.querySelectorAll<HTMLElement>("[data-tile]")];
  expect(new Set(tiles.map((t) => t.dataset.tile)).size).toBe(tiles.length);
  for (const t of tiles) {
    expect(t.querySelector("[data-face=rest]")).not.toBeNull();
    expect(t.querySelector<HTMLElement>("[data-face=open]")!.hidden).toBe(true);
  }
  return tiles;
}
const playersIn = (root: ParentNode, side: string) =>
  [...new Set([...root.querySelectorAll<HTMLElement>(`[data-tile][data-team=${side}]`)].map((t) => t.dataset.player))].sort();
const draw = (board: typeof FootballUnits, a: LiveTeam, h: LiveTeam) => {
  document.body.innerHTML = `<main>${renderToStaticMarkup(createElement(board, { away: a, home: h }))}</main>`;
  return document.querySelector("main")!;
};

describe("the football boards on the page", () => {
  it("unit boxes: both arrangements drawn, away with the ball first, every player of both teams in each", () => {
    const root = draw(FootballUnits, away, home);
    checkTiles(root);
    const [first, second] = root.querySelectorAll<HTMLElement>("[data-possession]");
    expect([first.hidden, second.hidden]).toEqual([false, true]);
    expect(first.textContent).toContain("Otters have the ball");
    expect(second.textContent).toContain("Foxes have the ball");
    // Offense: the two-way RB/S is a back; on defense he's a safety. Others hold the ATH and the blank.
    expect(first.querySelector("[data-tile='away:a22:o-qbrb']")).not.toBeNull();
    expect(second.querySelector("[data-tile='away:a22:d-db']")).not.toBeNull();
    expect(first.querySelector("[data-tile='away:a9:o-others']")).not.toBeNull();
    expect(first.querySelector("[data-tile='home:h9:d-others']")).not.toBeNull();
    // Offense players on the offense chart, defense on the defense chart.
    expect(first.querySelector("[data-player=a7]")).not.toBeNull();
    expect(first.querySelector("[data-player=a90]")).toBeNull();
    expect(first.querySelector("[data-player=h90]")).not.toBeNull();
  });

  it("formation: eleven a side on the field, everyone else in the strip, in both arrangements", () => {
    const root = draw(FootballFormation, away, home);
    checkTiles(root);
    for (const arrangement of root.querySelectorAll<HTMLElement>("[data-possession]")) {
      expect(arrangement.querySelectorAll("[data-spot]")).toHaveLength(22);
      expect(playersIn(arrangement, "away")).toEqual(ids2(away));
      expect(playersIn(arrangement, "home")).toEqual(ids2(home));
    }
    const [first] = root.querySelectorAll<HTMLElement>("[data-possession]");
    expect(first.querySelector("[data-tile='away:a7:fo-QB']")).not.toBeNull();
    expect(first.querySelector("[data-tile='home:h2:fd-FS']")).not.toBeNull();
    expect(first.querySelector("[data-tile='away:a39:so']")).not.toBeNull();
  });

  it("number rows: every player once, and a team with none says so", () => {
    const root = draw(FootballRows, away, liveTeam("home", "Foxes", []));
    const tiles = checkTiles(root);
    expect(tiles.map((t) => t.dataset.player).sort()).toEqual(ids2(away));
    expect(root.textContent).toContain("No players saved");
  });

  it("formation: an open spot spreads into empty neighbours or widens its column, and goes back when closed", () => {
    const root = draw(FootballFormation, away, home);
    const writer = createBoardWriter(root, { arrange: arrangeFormation });
    const spot = (key: string) => root.querySelector<HTMLElement>(`[data-tile='${key}']`)!.closest<HTMLElement>("[data-spot]")!;
    // The QB, a step back with the slot two columns over: spreads to 3-5.
    writer.open("away:a7:fo-QB");
    expect(spot("away:a7:fo-QB").style.gridColumn).toBe("3 / 6");
    // The center, on a full line: no empty neighbour, so column 4 gets wider. Up to three stay open (Jed, Dec 3), so the QB keeps its spread.
    writer.open("away:a52:fo-C");
    expect(spot("away:a7:fo-QB").style.gridColumn).toBe("3 / 6");
    const line = spot("away:a52:fo-C").parentElement!;
    expect(line.style.gridTemplateColumns.split("minmax").length - 1).toBe(8);
    expect(line.style.gridTemplateColumns).toContain("2.2fr");
    writer.closeAll();
    expect(line.style.gridTemplateColumns).toBe("");
    expect(spot("away:a52:fo-C").style.gridColumn).toBe("4");
    writer.destroy();
  });

  it("formation: switching closes every tile and flips which arrangement shows, by the button and by Tab, not from a text field", async () => {
    (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
    document.body.innerHTML = "<main></main><input id='typing' />";
    const host = document.querySelector("main")!;
    const reactRoot = createRoot(host);
    await act(async () => reactRoot.render(createElement(FootballFormation, { away, home })));
    const writer = createBoardWriter(host, { arrange: arrangeFormation });
    const [first, second] = host.querySelectorAll<HTMLElement>("[data-possession]");
    expect([first.hidden, second.hidden]).toEqual([false, true]);

    writer.open("away:a7:fo-QB");
    expect(writer.openKeys()).toEqual(["away:a7:fo-QB"]);
    first.querySelector<HTMLButtonElement>("button:not([data-face]):not([data-close])")!.click();
    expect(writer.openKeys()).toEqual([]);
    expect([first.hidden, second.hidden]).toEqual([true, false]);

    const tab = (target: EventTarget) => {
      const event = new KeyboardEvent("keydown", { key: "Tab", bubbles: true, cancelable: true });
      target.dispatchEvent(event);
      return event.defaultPrevented;
    };
    expect(tab(document.body)).toBe(true);
    expect([first.hidden, second.hidden]).toEqual([false, true]);
    expect(tab(document.getElementById("typing")!)).toBe(false);
    expect([first.hidden, second.hidden]).toEqual([false, true]);

    writer.destroy();
    await act(async () => reactRoot.unmount());
  });
});
