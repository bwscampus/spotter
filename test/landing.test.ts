import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { camera, IMAGE_H, IMAGE_W, LAPTOP_QUAD, project, quadMatrix } from "@/lib/landing/camera";
import data from "@/lib/practice/basketball.json";
import { PRACTICE_BOARD, PRACTICE_CALLS, PRACTICE_STEP, PRACTICE_VOICE } from "@/lib/practice/liveTeams";

// The landing page (Jed, Dec 3): the practice teams drawn as the real live
// board, the names its boards "hear", and the press-box camera's math.

const script = readFileSync(new URL("../docs/practice-script.md", import.meta.url), "utf8");
const players = [...PRACTICE_BOARD.away.players, ...PRACTICE_BOARD.home.players];

describe("the practice board", () => {
  it("is Kettle Creek at Ashford Glen, built by the live board's own builder", () => {
    expect(`${PRACTICE_BOARD.away.school} ${PRACTICE_BOARD.away.mascot}`).toBe("Kettle Creek Comets");
    expect(`${PRACTICE_BOARD.home.school} ${PRACTICE_BOARD.home.mascot}`).toBe("Ashford Glen Falcons");
    expect(PRACTICE_BOARD.away.side).toBe("away");
    expect(PRACTICE_BOARD.home.side).toBe("home");
  });

  it("has every player once, with an id no other player shares", () => {
    expect(PRACTICE_BOARD.away.players).toHaveLength(14);
    expect(PRACTICE_BOARD.home.players).toHaveLength(14);
    expect(new Set(players.map((p) => p.id)).size).toBe(28);
    // The 0 and the 00 stay two players.
    expect(players.find((p) => p.id === "falcons-0")?.last).toBe("Pruitt");
    expect(players.find((p) => p.id === "falcons-00")?.last).toBe("Nwachukwu");
  });

  it("carries the records from the schedules, and the game day marked", () => {
    for (const [team, side] of [
      [data.teams.find((t) => t.key === data.matchup.home)!, PRACTICE_BOARD.home],
      [data.teams.find((t) => t.key === data.matchup.away)!, PRACTICE_BOARD.away],
    ] as const) {
      const played = team.schedule.filter((g) => g.team_score !== null && g.opponent_score !== null);
      const won = played.filter((g) => g.team_score! > g.opponent_score!).length;
      expect(side.record).toBe(`${won}-${played.length - won}`);
    }
    const today = PRACTICE_BOARD.home.results.filter((g) => g.today);
    expect(today).toHaveLength(1);
    expect(today[0].opponent).toBe("Kettle Creek");
    expect(data.matchup.game_date).toBe("2026-12-11");
  });

  it("has a made-up coach and storylines for each team", () => {
    for (const team of [PRACTICE_BOARD.away, PRACTICE_BOARD.home]) {
      expect(team.coach).toBeTruthy();
      expect(team.storylines.length).toBeGreaterThan(0);
    }
  });
});

describe("the names the landing boards hear", () => {
  it.each(PRACTICE_CALLS)("$name: on the board, named in the line, and a line from the practice call", (call) => {
    const player = players.find((p) => p.id === call.playerId);
    expect(player?.last).toBe(call.name);
    expect(call.heard).toContain(call.name);
    expect(script).toContain(call.heard);
  });

  it("goes back and forth between the teams", () => {
    const sides = PRACTICE_CALLS.map((c) => c.playerId.split("-")[0]);
    sides.forEach((side, i) => expect(side).not.toBe(sides[(i + 1) % sides.length]));
  });
});

describe("the press-box camera", () => {
  it("puts the laptop board's corners on the laptop screen in the picture", () => {
    const m = quadMatrix(800, 500, LAPTOP_QUAD);
    const corners = [project(m, 0, 0), project(m, 800, 0), project(m, 800, 500), project(m, 0, 500)];
    corners.forEach(([x, y], i) => {
      expect(x).toBeCloseTo(LAPTOP_QUAD[i][0], 6);
      expect(y).toBeCloseTo(LAPTOP_QUAD[i][1], 6);
    });
  });

  it("covers the window with the picture and never shows past its edges", () => {
    for (const [w, h] of [
      [1440, 900],
      [1280, 800],
      [390, 844],
    ]) {
      for (const zoom of [1, 1.62]) {
        const c = camera(w, h, 0.72, 0.56, zoom);
        expect(IMAGE_W * c.s).toBeGreaterThanOrEqual(w);
        expect(IMAGE_H * c.s).toBeGreaterThanOrEqual(h);
        expect(c.tx).toBeLessThanOrEqual(0);
        expect(c.ty).toBeLessThanOrEqual(0);
        expect(c.tx + IMAGE_W * c.s).toBeGreaterThanOrEqual(w - 1e-6);
        expect(c.ty + IMAGE_H * c.s).toBeGreaterThanOrEqual(h - 1e-6);
      }
    }
  });

  it("centres the focus point when the picture has room", () => {
    const c = camera(1280, 720, 0.5, 0.5, 1.62);
    expect(c.tx + 0.5 * IMAGE_W * c.s).toBeCloseTo(640, 6);
    expect(c.ty + 0.5 * IMAGE_H * c.s).toBeCloseTo(360, 6);
  });
});

describe("the onboarding practice step's teams (Jed, Dec 7)", () => {
  const teams = [PRACTICE_STEP.board.away, PRACTICE_STEP.board.home];

  it("shows ten a side with no pronunciations, the named players among them", () => {
    for (const team of teams) {
      expect(team.players).toHaveLength(10);
      expect(team.players.every((p) => p.respelling === null && p.lead.length > 0)).toBe(true);
    }
    expect(teams.flatMap((t) => t.players.map((p) => p.last))).toEqual(expect.arrayContaining(["Pruitt", "Hargrove"]));
    // Everywhere else keeps them.
    expect(PRACTICE_BOARD.home.players.some((p) => p.respelling)).toBe(true);
  });

  it("listens for exactly the players it shows, hard names by how they're said", () => {
    const { home, away } = PRACTICE_STEP.voice.voice;
    expect([...home, ...away].map((p) => p.rosterId).sort()).toEqual(teams.flatMap((t) => t.players.map((p) => p.id)).sort());
    const all = [...PRACTICE_VOICE.voice.home, ...PRACTICE_VOICE.voice.away];
    for (const p of [...home, ...away]) expect(all).toContainEqual(p);
  });
});
