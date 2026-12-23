import { describe, expect, it } from "vitest";
import { leadColumns, liveTeam, NO_TEAM_COLOR, playerStats, statCells, type PlayerSource } from "@/lib/live/board";
import { builtIn, isLayoutKey, layoutPatch, layoutsFor, mineKey, savedLayout, type LayoutKey } from "@/lib/live/layouts";
import { cleanStartRequest } from "@/lib/startGame";

// The live screen's data (Phase 5): saved stat lines read as cells, a team's
// record and numbers from its schedule, and which board a sport opens with.
// Every name is made up.

describe("statCells", () => {
  it("reads label-first cells as uploads save them, skipping games played", () => {
    expect(statCells("PPG 19.0, RPG 4.3, GP 4")).toEqual([
      { label: "PPG", value: "19.0" },
      { label: "RPG", value: "4.3" },
    ]);
  });

  it("reads value-first cells and a named table, with the table's short name when asked", () => {
    expect(statCells("19.0 PPG · 4.3 RPG")).toEqual([
      { label: "PPG", value: "19.0" },
      { label: "RPG", value: "4.3" },
    ]);
    expect(statCells("Rushing: ATT 88, YDS 455, TD 9", true)).toEqual([
      { label: "Rush ATT", value: "88" },
      { label: "Rush YDS", value: "455" },
      { label: "Rush TD", value: "9" },
    ]);
    expect(statCells("Passing: C-A 102-164", false)).toEqual([{ label: "C-A", value: "102-164" }]);
  });

  it("drops what isn't a cell", () => {
    expect(statCells("Great hands, team captain")).toEqual([]);
  });
});

describe("playerStats", () => {
  it("leads with the first line's first four and keeps up to six more", () => {
    const { lead, more } = playerStats(["PPG 19.0, RPG 4.3, APG 4.8, SPG 2.3, BPG 0.3", "GP 4, FGM 27, FGA 56, 3PM 10, 3PA 25, FTM 12, FTA 14"]);
    expect(lead.map((s) => s.label)).toEqual(["PPG", "RPG", "APG", "SPG"]);
    expect(more.map((s) => s.label)).toEqual(["BPG", "FGM", "FGA", "3PM", "3PA", "FTM"]);
  });

  it("is empty without lines", () => {
    expect(playerStats([])).toEqual({ lead: [], more: [] });
  });
});

describe("leadColumns", () => {
  it("picks the labels most players lead with, in their order", () => {
    const players = [
      {
        lead: [
          { label: "PPG", value: "1" },
          { label: "RPG", value: "1" },
          { label: "APG", value: "1" },
        ],
      },
      {
        lead: [
          { label: "PPG", value: "1" },
          { label: "APG", value: "1" },
        ],
      },
      { lead: [{ label: "SV%", value: "1" }] },
    ];
    expect(leadColumns(players, 2)).toEqual(["PPG", "APG"]);
    expect(leadColumns([], 3)).toEqual([]);
  });
});

const player = (over: Partial<PlayerSource>): PlayerSource => ({
  id: "p1",
  jersey: "5",
  first_name: "Dario",
  last_name: "Quellenbach",
  position: "G",
  grade: "Sr",
  height: null,
  weight: null,
  pronunciations: [],
  starter: true,
  facts: [],
  season_lines: [],
  ...over,
});

describe("liveTeam", () => {
  const team = { id: "t1", school: "Ashford Glen", mascot: "Falcons", color: "#7a1f2b", coach: "Dana Whitfield", storylines: ["Nine straight home wins"] };
  const game = (date: string, us: number | null, them: number | null, league = false) => ({
    game_date: date,
    opponent: "Harlow Bay",
    site: "H" as const,
    team_score: us,
    opponent_score: them,
    is_league: league,
  });

  it("works out the record, streak, league record and scoring from the schedule", () => {
    const built = liveTeam(
      "home",
      team,
      [],
      [
        game("2026-11-24", 50, 60, true),
        game("2026-11-20", 70, 60),
        game("2026-11-28", 80, 70, true),
        game("2026-12-01", 66, 60),
        game("2026-12-11", null, null),
      ],
      "basketball",
      "2026-12-11",
    );
    expect(built.record).toBe("3-1");
    expect(built.streak).toBe("W2");
    expect(built.numbers).toEqual([
      { label: "League", value: "1-1" },
      { label: "PPG", value: "66.5" },
      { label: "Allowed", value: "62.5" },
    ]);
    expect(built.results.map((r) => r.date)).toEqual(["11/20", "11/24", "11/28", "12/1", "12/11"]);
    expect(built.results[4]).toMatchObject({ result: null, today: true });
    expect(built.results[1]).toMatchObject({ result: "L 50-60", site: "vs" });
  });

  it("has no record, streak or numbers without scores, and a quiet color without one", () => {
    const built = liveTeam("away", { ...team, color: null, mascot: null }, [], [], "volleyball", null);
    expect(built).toMatchObject({ record: null, streak: null, numbers: [], color: NO_TEAM_COLOR, mascot: "" });
  });

  it("shows no scoring for volleyball, whose scores are sets", () => {
    expect(liveTeam("home", team, [], [game("2026-11-20", 3, 1)], "volleyball", null).numbers).toEqual([]);
  });

  it("builds each player's tile strings, with a dash for no jersey and no long respelling", () => {
    const [a, b] = liveTeam(
      "home",
      team,
      [
        player({ pronunciations: ["kwell-en-BAHK"], season_lines: ["PPG 19.0"] }),
        player({ id: "p2", jersey: null, first_name: null, pronunciations: ["say it like the town in the north"] }),
      ],
      [],
      "basketball",
      null,
    ).players;
    expect(a).toMatchObject({ jersey: "5", respelling: "kwell-en-BAHK", lead: [{ label: "PPG", value: "19.0" }] });
    expect(b).toMatchObject({ jersey: "–", first: "", respelling: null, lead: [], more: [] });
  });
});

describe("board layouts (Jed, Dec 22: one board per sport, Boxes or Rows, and your own)", () => {
  const MINE = [{ id: "00000000-0000-4000-8000-000000000001", name: "Old sheet" }];
  const PREP = ["basketball", "baseball", "softball", "football", "volleyball", "ice_hockey"];

  it("offers exactly one built-in board for each sport, first, then your own", () => {
    for (const sport of [...PREP, "lacrosse"]) expect(layoutsFor(sport), sport).toHaveLength(1);
    expect(layoutsFor("football", MINE).map((l) => l.name)).toEqual(["StatCast board", "Old sheet"]);
  });

  it("with no board of your own, opens the built-in one with nothing to pick: Boxes until they switch", () => {
    for (const sport of PREP) {
      expect(savedLayout({}, sport), sport).toBe("boxes");
      expect(savedLayout(null, sport), sport).toBe("boxes");
      expect(savedLayout({ [sport]: "rows" }, sport), sport).toBe("rows");
    }
    expect(savedLayout({}, "lacrosse")).toBe("a");
  });

  it("with boards of your own, asks once", () => {
    expect(savedLayout({}, "basketball", MINE)).toBeNull();
    expect(savedLayout({ basketball: "rows" }, "basketball", MINE)).toBe("rows");
  });

  it("a saved board that was removed opens the built-in one in Boxes, with or without your own", () => {
    for (const key of ["a", "b", "c", "basketball-c", "", 7]) {
      expect(savedLayout({ basketball: key }, "basketball"), String(key)).toBe("boxes");
      expect(isLayoutKey("basketball", key), String(key)).toBe(false);
    }
    for (const key of ["a", "b", "c"]) expect(savedLayout({ football: key }, "football", MINE), key).toBe("boxes");
    expect(savedLayout(["a"], "basketball")).toBe("boxes");
  });

  it("keeps each sport's own view, and remembers it while a board of yours is the one used last", () => {
    let saved: Record<string, string> = {};
    const use = (sport: string, key: LayoutKey) => (saved = { ...saved, ...layoutPatch(sport, key) });
    use("basketball", "rows");
    use("football", "boxes");
    expect([savedLayout(saved, "basketball"), savedLayout(saved, "football")]).toEqual(["rows", "boxes"]);
    use("basketball", mineKey(MINE[0].id));
    expect(savedLayout(saved, "basketball", MINE)).toBe(mineKey(MINE[0].id));
    expect(builtIn("basketball", saved)).toBe("rows");
  });
});

describe("cleanStartRequest", () => {
  it("takes a scheduled game's id, or two different teams", () => {
    expect(cleanStartRequest({ game: "g1" })).toEqual({ game: "g1" });
    expect(cleanStartRequest({ homeId: "h", awayId: "a", neutral: true, timeZone: "America/Chicago" })).toEqual({
      homeId: "h",
      awayId: "a",
      neutral: true,
      timeZone: "America/Chicago",
    });
    expect(cleanStartRequest({ homeId: "h", awayId: "a" })).toMatchObject({ neutral: false, timeZone: "UTC" });
  });

  it("refuses anything else", () => {
    expect(cleanStartRequest(null)).toBeNull();
    expect(cleanStartRequest({ homeId: "h", awayId: "h" })).toBeNull();
    expect(cleanStartRequest({ homeId: "h" })).toBeNull();
    expect(cleanStartRequest({ game: 7 })).toBeNull();
    expect(cleanStartRequest({ game: "x".repeat(65) })).toBeNull();
  });
});
