import { describe, expect, it } from "vitest";
import { footballRoles } from "@/lib/live/football";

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

  it("reads a spotting board's headings: one for the secondary, and one that doesn't say lineman or linebacker", () => {
    expect(groups("WR, Secondary")).toEqual(["WR", "DB"]);
    expect(footballRoles("Front seven")).toEqual([{ group: "LB", label: "", unit: "defense" }]);
    expect(groups("OL, DL, Front seven")).toEqual(["OL", "DL", "LB"]);
  });
});
