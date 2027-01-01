import { describe, expect, it } from "vitest";
import { addTeamLine, noMatch, slotToAdd, type GameTeam } from "@/lib/createGame";

const team = (id: string, sport = "basketball") => ({ id, school: id, mascot: "", sport, season: "2026-27", color: "#123456" }) as GameTeam;
const [a, b, f] = [team("a"), team("b"), team("f", "football")];

// A game needs two teams, and Create game says so and has the place to add the second (Jed, Dec 30).
describe("the team a game is missing", () => {
  const slot = (home: GameTeam | null, away: GameTeam | null, teams: number, adding: "home" | "away" | null = null) => slotToAdd({ home, away, adding, teams });

  it("is the empty line once the other has a team", () => {
    expect(slot(a, null, 1)).toBe("away");
    expect(slot(null, a, 1)).toBe("home");
  });

  it("is Home with no teams at all, and nobody before one is picked", () => {
    expect(slot(null, null, 0)).toBe("home");
    expect(slot(null, null, 3)).toBeNull();
    expect(slot(a, b, 2)).toBeNull();
  });

  it("is wherever Add a team was picked", () => {
    expect(slot(a, b, 2, "home")).toBe("home");
  });

  it("says what's missing, and offers the teams already here", () => {
    const line = (teams: GameTeam[], home: GameTeam | null = a) => addTeamLine({ slot: home ? "away" : "home", home, away: null, teams, neutral: false });
    expect(line([], null)).toBe("A game needs two teams. Add the first one.");
    expect(line([a])).toBe("Add the other team to start.");
    expect(addTeamLine({ slot: "away", home: a, away: null, teams: [a, b], neutral: false, gone: true })).toBe(
      "This game's away team was deleted. Pick another above, or add it here.",
    );
    // Another sport's team isn't one to pick.
    expect(line([a, f])).toBe("Add the other team to start.");
    expect(line([a, b])).toBe("Pick the other team above to start, or add it here.");
    expect(line([a, b], null)).toBe("Add the home team.");
  });
});

describe("a team that isn't offered", () => {
  it("is on the other line already, not missing", () => {
    expect(noMatch("a", a, "Home")).toBe("a is already in Home. Pick another team.");
    expect(noMatch("zzz ", a, "Home")).toBe("No team matches “zzz”.");
    expect(noMatch("a", null, "Home")).toBe("No team matches “a”.");
  });
});
