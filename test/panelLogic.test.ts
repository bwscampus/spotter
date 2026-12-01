import { describe, expect, it } from "vitest";
import type { KeyedPlayer } from "@/lib/cards/playerKey";
import { hasLeaders, NO_LEADER, seasonLeaders } from "@/lib/panel/leaders";
import { NO_SCHEDULE_TEXT, scheduleView, streakLine } from "@/lib/panel/view";
import type { ScheduleGame } from "@/lib/schedule/types";

// =============================================================================
// What is kept of the old team panel's logic (build phase 2): who leads each
// category, and a team's schedule in words. The panel itself is gone (the
// board's Roster and Schedule tabs replace it); the storyline engine reads these.
// Every player and school here is made up.
// =============================================================================

// -----------------------------------------------------------------------------
// The leaders
// -----------------------------------------------------------------------------

function player(playerId: string, side: "home" | "away", last: string, season: KeyedPlayer["season"] = null): KeyedPlayer {
  return { playerId, side, jersey: playerId.replace(/\D/g, ""), first: null, last, position: null, season };
}

const ROSTER: KeyedPlayer[] = [
  player("H7-BRANDT", "home", "Brandt", { pass_yds: 1840, pass_cmp: 120, pass_att: 190, rush_yds: 60, rush_att: 22 }),
  player("H22-OKAFOR", "home", "OKAFOR", { rush_yds: 902, rush_att: 140, rush_td: 11, rec: 12, rec_yds: 95, tkl: 0 }),
  player("H4-VANDERKELLEN-RUIZ", "home", "Vanderkellen-Ruiz", { rec: 40, rec_yds: 610 }),
  player("H44-PRUETT", "home", "Pruett", { tkl: 61 }),
  player("A9-LINDQVIST", "away", "Lindqvist", { pass_yds: 900, pass_cmp: 70, pass_att: 120 }),
];

describe("the season's leaders", () => {
  it("come from the uploaded season stats, thousands with a comma", () => {
    const boxes = seasonLeaders(ROSTER, "home");
    expect(boxes.map((box) => [box.number, box.support, box.name])).toEqual([
      ["1,840", "120-190", "Brandt"],
      ["902", "140 car, 11 TD", "Okafor"],
      ["610", "40 rec", "Vanderkellen-Ruiz"],
      ["61", "", "Pruett"],
    ]);
  });

  it("leaves the TD out when there is none", () => {
    const roster = [player("H22-OKAFOR", "home", "Okafor", { rush_yds: 40, rush_att: 6 })];
    expect(seasonLeaders(roster, "home")[1].support).toBe("6 car");
  });

  it("gives a tie to roster order", () => {
    const roster = [player("H22-OKAFOR", "home", "Okafor", { tkl: 4 }), player("H44-PRUETT", "home", "Pruett", { tkl: 4 })];
    expect(seasonLeaders(roster, "home")[3].name).toBe("Okafor");
    expect(seasonLeaders([...roster].reverse(), "home")[3].name).toBe("Pruett");
  });

  it("shows – and no name before anyone has a stat in a category", () => {
    for (const box of seasonLeaders([player("H22-OKAFOR", "home", "Okafor")], "home")) {
      expect(box).toMatchObject({ number: NO_LEADER, support: "", name: null });
    }
  });

  it("counts a player with a stat in the category even at negative yards", () => {
    const roster = [player("H22-OKAFOR", "home", "Okafor", { rush_att: 2, rush_yds: -3 })];
    expect(seasonLeaders(roster, "home")[1]).toMatchObject({ number: "-3", support: "2 car", name: "Okafor" });
  });

  it("are left out for a sport without numbers", () => {
    expect(hasLeaders("football")).toBe(true);
    // Basketball and volleyball have their own four since Nov 2.
    expect(hasLeaders("basketball")).toBe(true);
    expect(hasLeaders("volleyball")).toBe(true);
    expect(hasLeaders("lacrosse")).toBe(false);
    expect(hasLeaders(null)).toBe(false);
  });
});

// Nov 2: basketball and volleyball season stats are numbers, with their own four leaders. Made-up names.
describe("basketball and volleyball season leaders", () => {
  const player = (playerId: string, last: string, season: Record<string, number> | null, side: "home" | "away" = "home") => ({
    playerId,
    side,
    jersey: playerId.replace(/\D/g, ""),
    first: null,
    last,
    position: null,
    season,
  });

  it("leads basketball by per-game average when games are known, PTS, REB, AST, STL", () => {
    const roster = [
      player("H3-FERREIRA", "FERREIRA", { gp: 10, pts: 184, reb: 40, ast: 52, stl: 21 }),
      // More points in all, but in more games: behind on average.
      player("H24-MBEKI", "MBEKI", { gp: 20, pts: 240, oreb: 80, dreb: 116, ast: 10, stl: 8 }),
      player("A5-PRUITT", "PRUITT", { gp: 10, pts: 400 }, "away"),
    ];
    const boxes = seasonLeaders(roster, "home", "basketball");
    expect(boxes.map((box) => [box.category, box.number, box.unit, box.name])).toEqual([
      ["PTS", "18.4", "PPG", "Ferreira"],
      ["REB", "9.8", "RPG", "Mbeki"],
      ["AST", "5.2", "APG", "Ferreira"],
      ["STL", "2.1", "SPG", "Ferreira"],
    ]);
  });

  it("uses basketball totals when the sheet gave no games played", () => {
    const boxes = seasonLeaders([player("H3-FERREIRA", "FERREIRA", { pts: 184 })], "home", "basketball");
    expect(boxes[0]).toMatchObject({ number: "184", unit: "PTS", name: "Ferreira" });
    expect(boxes[1]).toMatchObject({ number: "–", name: null });
  });

  it("leads volleyball by totals, KILLS with kills per set, AST, DIGS, ACES", () => {
    const roster = [
      player("H7-HALVORSEN", "HALVORSEN", { gp: 20, sets: 80, kills: 312, aces: 41 }),
      player("H12-SALDANA", "SALDANA", { gp: 20, sets: 80, assists: 804, digs: 120 }),
      player("H2-PREWITT", "PREWITT", { gp: 20, sets: 80, digs: 402 }),
    ];
    const boxes = seasonLeaders(roster, "home", "volleyball");
    expect(boxes.map((box) => [box.category, box.number, box.unit, box.support, box.name])).toEqual([
      ["KILLS", "312", "KILLS", "3.9/set", "Halvorsen"],
      ["AST", "804", "AST", "", "Saldana"],
      ["DIGS", "402", "DIGS", "", "Prewitt"],
      ["ACES", "41", "ACES", "", "Halvorsen"],
    ]);
  });
});

// -----------------------------------------------------------------------------
// The half's words
// -----------------------------------------------------------------------------

describe("a half's schedule", () => {
  const games: ScheduleGame[] = [
    { date: "2026-10-23", opponent: "Kettle Creek", site: "A", teamScore: 24, opponentScore: 21, league: true },
    { date: "2026-10-16", opponent: "Harlow Ridge", site: "H", teamScore: 10, opponentScore: 17, league: false },
    { date: "2026-11-06", opponent: "Coastline", site: "N", teamScore: null, opponentScore: null, league: true },
  ];

  it("has the record, the league record, the rows newest first, the streak and the next game", () => {
    const view = scheduleView(games, "2026-10-28");
    expect(view).toMatchObject({ hasSchedule: true, record: "1-1", league: "1-0 league", streak: "Won 1", next: "Fri Nov 6 vs Coastline" });
    expect(view.rows.map((row) => [row.date, row.result, row.site, row.opponent, row.score])).toEqual([
      ["Oct 23", "W", "@", "Kettle Creek", "24-21"],
      ["Oct 16", "L", "vs", "Harlow Ridge", "10-17"],
    ]);
    expect(streakLine(view)).toBe("Won 1 · Next: Fri Nov 6 vs Coastline");
  });

  it("shows the streak only when no game is left, and no league line without league games", () => {
    const view = scheduleView(games.slice(0, 2), "2026-10-28");
    expect(streakLine(view)).toBe("Won 1");
    expect(view.league).toBe("1-0 league");
    expect(scheduleView([games[1]!], "2026-10-28").league).toBe("");
  });

  it("says there is none with no schedule saved", () => {
    expect(scheduleView(undefined, "2026-10-28")).toMatchObject({ hasSchedule: false, record: "", rows: [] });
    expect(NO_SCHEDULE_TEXT).toBe("No schedule. Add one on the team page.");
  });
});
