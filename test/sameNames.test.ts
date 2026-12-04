import { describe, expect, it } from "vitest";
import { slotLabel, sportWarning, suggestTeams, type GameTeam } from "@/lib/createGame";
import { findSameNames, opensFirst, type NamePlayer } from "@/lib/sameNames";

// Every name here is made up.
let next = 1;
const player = (side: "home" | "away", first: string, last: string, callRate = 0): NamePlayer => ({
  id: `p${next++}`,
  jersey: String(next),
  first,
  last,
  side,
  callRate,
});

describe("findSameNames", () => {
  it("is empty when no last names match or sound alike", () => {
    expect(findSameNames([player("home", "Andre", "Whitcombe")], [player("away", "Bryce", "Halvorsen")])).toEqual([]);
  });

  it("groups the same last name across the two teams, better stats first", () => {
    const low = player("home", "Caleb", "Smith", 4);
    const high = player("away", "Jeremiah", "Smith", 22);
    const [group] = findSameNames([low], [high]);
    expect(group.players.map((p) => p.id)).toEqual([high.id, low.id]);
    expect(group.allOpen).toBe(false);
  });

  it("groups brothers on one team", () => {
    const groups = findSameNames([player("home", "Daniel", "Okafor", 14), player("home", "Samuel", "Okafor", 11)], []);
    expect(groups).toHaveLength(1);
    expect(groups[0].allOpen).toBe(true);
  });

  it("groups last names that sound alike", () => {
    const groups = findSameNames([player("home", "Grady", "Fennimore", 9)], [player("away", "Nico", "Fenimore", 2)]);
    expect(groups).toHaveLength(1);
    expect(groups[0].players.map((p) => p.last)).toEqual(["Fennimore", "Fenimore"]);
  });

  it("keeps home first when nobody has stats", () => {
    const home = player("home", "Luis", "Reyes");
    const away = player("away", "Mateo", "Reyes");
    expect(findSameNames([home], [away])[0].players[0].id).toBe(home.id);
  });

  it("lists the groups with the best-called player first", () => {
    const groups = findSameNames(
      [player("home", "A", "Reyes"), player("home", "B", "Smith", 20)],
      [player("away", "C", "Reyes"), player("away", "D", "Smith", 2)],
    );
    expect(groups.map((g) => g.players[0].last)).toEqual(["Smith", "Reyes"]);
  });
});

describe("opensFirst", () => {
  const high = player("home", "Jeremiah", "Smith", 22);
  const low = player("away", "Caleb", "Smith", 4);
  const [group] = findSameNames([high], [low]);

  it("opens everyone until there's a pick (Jed, Dec 3)", () => {
    expect(opensFirst(group, undefined)).toEqual([high.id, low.id]);
  });

  it("opens the pick", () => {
    expect(opensFirst(group, low.id)).toEqual([low.id]);
  });

  it("ignores a pick from outside the group", () => {
    expect(opensFirst(group, "someone-else")).toEqual([high.id, low.id]);
  });

  it("opens everyone when they're all called a lot, whatever was picked (Jed, Dec 2)", () => {
    const a = player("home", "Daniel", "Okafor", 14);
    const b = player("home", "Samuel", "Okafor", 11);
    const [both] = findSameNames([a, b], []);
    expect(opensFirst(both, b.id).sort()).toEqual([a.id, b.id].sort());
  });
});

const team = (id: string, sport: string, school = id): GameTeam => ({ id, school, mascot: null, sport, season: "2026-27", color: null });

describe("suggestTeams", () => {
  const teams = [team("Mariners", "basketball"), team("Lions", "basketball"), team("Lakers", "football")];

  it("offers every team before either line has one", () => {
    expect(suggestTeams(teams, "", null)).toHaveLength(3);
  });

  it("offers only the other team's sport until something is typed", () => {
    expect(suggestTeams(teams, "", teams[0]).map((t) => t.id)).toEqual(["Lions"]);
  });

  it("finds any team by typing, but never the other line's team", () => {
    expect(suggestTeams(teams, "la", teams[0]).map((t) => t.id)).toEqual(["Lakers"]);
    expect(suggestTeams(teams, "mar", teams[0])).toEqual([]);
  });
});

describe("labels", () => {
  it("says Team 1 and Team 2 at a neutral site", () => {
    expect([slotLabel("home", false), slotLabel("away", false), slotLabel("home", true), slotLabel("away", true)]).toEqual([
      "Home",
      "Away",
      "Team 1",
      "Team 2",
    ]);
  });

  it("warns about two sports, naming the other line's", () => {
    expect(sportWarning(team("Lakers", "football"), team("Mariners", "basketball"), "home", false)).toBe("Different sport from Home (Basketball).");
    expect(sportWarning(team("Lions", "basketball"), team("Mariners", "basketball"), "home", false)).toBeNull();
  });
});
