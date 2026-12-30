import { describe, expect, it } from "vitest";
import { findPlayers } from "@/lib/live/findPlayer";

// The … menu's Find a player: the way to anyone on either roster when the mic isn't hearing (Dec 30). Every name is made up.

const player = (id: string, jersey: string, first: string, last: string) => ({ id, jersey, first, last });
const teams = [
  {
    mascot: "Lakers",
    school: "Lakeview",
    players: [player("a", "5", "Ann", "Núñez"), player("b", "52", "Rex", "Oldham"), player("c", "15", "Dee", "O'Shea-Banks")],
  },
  {
    mascot: "",
    school: "Fernhill",
    players: [player("d", "5", "Bo", "Fox"), player("e", "0", "Zé", ""), player("f", "00", "Al", "Rexford"), player("g", "–", "Cy", "Vance")],
  },
] as never;
const found = (typed: string, max?: number) => findPlayers(teams, typed, max).map((one) => one.id);

describe("find a player", () => {
  it("by number: the number itself first on both teams, then ones that start with it; 0 and 00 are different", () => {
    expect(found("5")).toEqual(["a", "d", "b"]);
    expect(found("#52")).toEqual(["b"]);
    expect(found("0")).toEqual(["e", "f"]);
    expect(found("00")).toEqual(["f"]);
  });

  it("by any part of a name, without its accents or marks, last names first", () => {
    expect(found("nun")).toEqual(["a"]);
    expect(found("rex")).toEqual(["f", "b"]);
    expect(found("oshea")).toEqual(["c"]);
    expect(found("banks")).toEqual(["c"]);
    expect(found("ann nunez")).toEqual(["a"]);
    expect(found("ze")).toEqual(["e"]);
  });

  it("says which team, stops at the most it can show, and finds nobody for nothing", () => {
    expect(findPlayers(teams, "5")[0]).toMatchObject({ name: "Ann Núñez", jersey: "5", team: "Lakers" });
    expect(findPlayers(teams, "bo")[0]).toMatchObject({ team: "Fernhill" });
    expect(found("5", 1)).toEqual(["a"]);
    expect(found("  ")).toEqual([]);
    expect(found("zzz")).toEqual([]);
  });
});
