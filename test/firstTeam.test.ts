import { describe, expect, it } from "vitest";
import {
  gameDate,
  addStatLine,
  mergeGameLines,
  noLines,
  cleanReadFiles,
  cleanTeamChoice,
  parseScore,
  planFirstTeam,
  scheduleRow,
  statLine,
} from "@/lib/firstTeam";
import type { LivePlayer } from "@/lib/live/board";
import { playerNumbers, type StatKind } from "@/lib/live/prep/stats";
import expected from "./fixtures/uploads/expected.json";

// Onboarding screen 3's first team, planned from what the upload engine read
// (lib/firstTeam.ts). Every name is made up.

const team = (school: string | null, extra: Record<string, unknown> = {}) => ({
  school,
  mascot: "Lakers",
  level: "varsity",
  sport: "Football",
  sportCode: "football",
  season: "2026-27",
  ...extra,
});
const player = (number: string | null, first: string, last: string, extra: Record<string, unknown> = {}) => ({
  number,
  first,
  last,
  position: "QB",
  grade: "Sr.",
  height: "6'1\"",
  weight: "185",
  pronunciation: null,
  unsure: false,
  ...extra,
});
const rosterFile = (index: number, players: unknown[], school = "Lakeview", extra: Record<string, unknown> = {}) => ({
  index,
  ok: true,
  source: "pdf",
  kinds: ["roster"],
  team: team(school, extra),
  players,
  stats: [],
  schedule: [],
});
const statsFile = (index: number, rows: unknown[], school = "Lakeview") => ({
  index,
  ok: true,
  source: "pdf",
  kinds: ["stats"],
  team: team(school),
  players: [],
  stats: [{ name: "Rushing", columns: ["ATT", "YDS", "TD"], rows }],
  schedule: [],
});
const row = (number: string | null, first: string | null, last: string | null, values: (string | null)[]) => ({
  number,
  first,
  last,
  date: null,
  opponent: null,
  values,
});
const choice = { name: "Lakeview", mascot: "Lakers", sport: "football" as const, season: "2026-27" };

describe("planFirstTeam", () => {
  it("makes the team from the roster, with each player's stat line and the board", () => {
    const files = cleanReadFiles([
      rosterFile(0, [player("0", "Marcus", "Okafor"), player("00", "Dante", "Velasquez", { pronunciation: "vel-ah-SKEZ" })]),
      statsFile(1, [row("00", "Dante", "Velasquez", ["88", "455", null])]),
    ]);
    const planned = planFirstTeam(choice, files);
    if (!planned.ok) throw new Error("no plan");
    const { roster, players, board } = planned.plan;
    expect(roster).toEqual({ school: "Lakeview", mascot: "Lakers", sport: "football", level: "varsity", season: "2026-27" });
    expect(players.map((p) => p.jersey)).toEqual(["0", "00"]);
    expect(players[1]).toMatchObject({
      first_name: "Dante",
      last_name: "Velasquez",
      pronunciations: ["vel-ah-SKEZ"],
      season_lines: ["Rushing: ATT 88, YDS 455"],
    });
    expect(board.players[1]).toMatchObject({ number: "00", statLine: "Rushing: ATT 88, YDS 455", flag: null });
    expect(board.notes).toEqual([]);
  });

  it("keeps a college roster's high school as a fact, and adds none when the file gives none (Jed, Dec 8)", () => {
    const files = cleanReadFiles([rosterFile(0, [player("3", "Jo", "Ruiz", { high_school: "Lincoln" }), player("4", "Al", "Wu")])]);
    const planned = planFirstTeam(choice, files);
    if (!planned.ok) throw new Error("no plan");
    expect(planned.plan.players[0].facts).toEqual(["Lincoln HS"]);
    expect("facts" in planned.plan.players[1]).toBe(false);
  });

  it("marks shared numbers and hard-to-read names, and says what's off underneath", () => {
    const files = cleanReadFiles([
      rosterFile(0, [player("7", "Owen", "Harrow"), player("7", "Wesley", "Harrow"), player("44", "Theo", "Marchand", { unsure: true })]),
      statsFile(1, [row("40", "Jordyn", "Achebe", ["4", "9", null])]),
    ]);
    const planned = planFirstTeam(choice, files);
    if (!planned.ok) throw new Error("no plan");
    expect(planned.plan.board.players.map((p) => p.flag)).toEqual([
      "Shares #7 with Wesley Harrow",
      "Shares #7 with Owen Harrow",
      "Name was hard to read: check the spelling",
    ]);
    expect(planned.plan.board.notes).toEqual([
      "#40 Jordyn Achebe is in the stats but not on the roster.",
      "Two players wear #7.",
      "One name was hard to read: #44.",
    ]);
  });

  it("leaves out a file about another team, and says so", () => {
    const files = cleanReadFiles([
      rosterFile(0, [player("5", "Elijah", "Brennan-Moss")]),
      statsFile(1, [row("5", "Renata", "Voss", ["1", "2", "3"])], "Northgate"),
    ]);
    const planned = planFirstTeam(choice, files);
    if (!planned.ok) throw new Error("no plan");
    expect(planned.plan.players[0].season_lines).toEqual([]);
    expect(planned.plan.board.notes).toEqual(["Nothing about Northgate Lakers was used here: that's another team."]);
  });

  // The made-up spotting board (hs-football-board.pdf), as it should be read: its stats are printed in each player's box, not in a table.
  it("gives a spotting board's players their stats, a line for each kind, with the numbers the prep board shows", () => {
    const board = expected["hs-football-board.pdf"];
    const read = {
      ...rosterFile(0, board.players),
      kinds: board.kinds,
      stats: board.tables.map((t) => ({ ...t, rows: t.rows.map((r) => ({ ...r, date: null, opponent: null })) })),
    };
    const planned = planFirstTeam(choice, cleanReadFiles([read]));
    if (!planned.ok) throw new Error("no plan");
    expect(planned.plan.board.notes.filter((note) => note.includes("not on the roster"))).toEqual([]);
    const { players } = planned.plan;
    const rested = (jersey: string, kind: StatKind) => {
      const season = players.find((p) => p.jersey === jersey)!.season_lines;
      return playerNumbers({ season, games: [], position: null, starter: false } as unknown as LivePlayer, kind, "football").rest.map(
        (cell) => cell && `${cell.value} ${cell.label}`,
      );
    };
    expect(rested("22", "rush")).toEqual(["151 CAR", "1,106 YDS", "12 TD"]);
    expect(rested("00", "rec")[1]).toBe("688 YDS");
    for (const p of players) expect(p.season_lines.length).toBeLessThanOrEqual(6);
  });

  it("saves the team's color from the roster file, and leaves it out when there's none", () => {
    const withColor = planFirstTeam(choice, cleanReadFiles([rosterFile(0, [player("1", "A", "B")], "Lakeview", { color: "#1D4E89" })]));
    const without = planFirstTeam(choice, cleanReadFiles([rosterFile(0, [player("1", "A", "B")])]));
    if (!withColor.ok || !without.ok) throw new Error("no plan");
    expect(withColor.plan.roster.primary_color).toBe("#1d4e89");
    expect("primary_color" in without.plan.roster).toBe(false);
    // One the announcer picked is the one that's saved.
    const picked = planFirstTeam({ ...choice, color: "#0b6e4f" }, cleanReadFiles([rosterFile(0, [player("1", "A", "B")])]));
    expect(picked.ok && picked.plan.roster.primary_color).toBe("#0b6e4f");
    expect(cleanTeamChoice({ ...choice, color: "navy" })).not.toHaveProperty("color");
  });

  it("uses the first of two rosters that put different people in the same numbers, and says so", () => {
    const planned = planFirstTeam(choice, cleanReadFiles([rosterFile(0, [player("1", "A", "B")]), rosterFile(1, [player("1", "C", "D")])]));
    if (!planned.ok) throw new Error("no plan");
    expect(planned.plan.players.map((p) => p.last_name)).toEqual(["B"]);
    expect(planned.plan.board.notes).toContain("There was a second roster too. Only the first one was used.");
  });

  it("never calls another sport's list or somebody's schedule a second roster", () => {
    const basketball = { mascot: null, sport: "Basketball", sportCode: "basketball" };
    const notes = (other: unknown) => {
      const planned = planFirstTeam(choice, cleanReadFiles([rosterFile(0, [player("1", "A", "B")]), other]));
      return planned.ok ? planned.plan.board.notes : [];
    };
    const line = "Nothing about basketball was used here: that's another team.";
    const list = rosterFile(1, [player("1", "C", "D"), player("2", "E", "F")]);
    expect(notes({ ...list, team: { ...list.team, school: null, ...basketball } })).toEqual([line]);
    const games = [{ date: "2026-12-04", opponent: "Corliss", location: "home", result: null }];
    expect(notes({ ...list, kinds: ["schedule"], players: [], schedule: games, team: { ...list.team, school: null, ...basketball } })).toEqual([line]);
  });

  it("says when the roster is from a season that's over", () => {
    const old = planFirstTeam({ ...choice, season: "2024-25" }, cleanReadFiles([rosterFile(0, [player("1", "A", "B")])]), new Date("2026-12-30T12:00:00Z"));
    expect(old.ok && old.plan.board.notes).toContain("This roster is from 2024-25. When you have this season's, drop it on the team's page.");
    const now = planFirstTeam({ ...choice, season: "2026-27" }, cleanReadFiles([rosterFile(0, [player("1", "A", "B")])]), new Date("2026-12-30T12:00:00Z"));
    expect(now.ok && now.plan.board.notes).toEqual([]);
  });

  it("needs a roster", () => {
    expect(planFirstTeam(choice, cleanReadFiles([statsFile(0, [row("5", "A", "B", ["1", "2", "3"])])]))).toEqual({ ok: false, code: "no_roster" });
  });

  it("keeps the schedule's games that have a date and a place", () => {
    const files = cleanReadFiles([
      {
        ...rosterFile(0, [player("1", "A", "B")]),
        kinds: ["roster", "schedule"],
        schedule: [
          { date: "2026-08-21", opponent: "Harbor Point", score: "(W) 28 - 14", site: "away", league: false },
          { date: "TBA", opponent: "St. Brendan", score: null, site: "home", league: true },
          { date: null, opponent: "Mesa Grande", score: null, site: "home", league: true },
        ],
      },
    ]);
    const planned = planFirstTeam(choice, files);
    if (!planned.ok) throw new Error("no plan");
    expect(planned.plan.schedule).toEqual([
      { game_date: "2026-08-21", opponent: "Harbor Point", site: "A", team_score: 28, opponent_score: 14, is_league: false },
    ]);
  });
});

describe("the pieces", () => {
  it("a stats row goes on its player by its table's scope (Phase 5)", () => {
    const lines = noLines();
    addStatLine(lines, { name: "Scoring", scope: "season", columns: ["PPG"], rows: [] }, row("3", "Tyson", "Hargrove", ["22.0"]));
    addStatLine(lines, { name: "Career", scope: "career", columns: ["PTS"], rows: [] }, row("3", "Tyson", "Hargrove", ["988"]));
    addStatLine(
      lines,
      { name: "Game log", scope: "game", columns: ["PTS", "REB"], rows: [] },
      { ...row("3", "Tyson", "Hargrove", ["24", "14"]), date: "2026-12-01", opponent: "Seaview" },
    );
    addStatLine(
      lines,
      { name: null, scope: "game", columns: ["PTS"], rows: [] },
      { ...row("3", "Tyson", "Hargrove", ["9"]), date: "Dec 1", opponent: "Seaview" },
    );
    expect(lines).toEqual({
      season_lines: ["Scoring: PPG 22.0"],
      career_lines: ["Career: PTS 988"],
      game_lines: [
        // A plain table name stays, so a storyline can tell which table a stat is from.
        { date: "2026-12-01", opponent: "Seaview", line: "Game log: PTS 24, REB 14" },
        // A date without its year isn't kept as one.
        { date: "", opponent: "Seaview", line: "PTS 9" },
      ],
    });
  });

  it("a box score's game joins the saved log; the same game again replaces its lines", () => {
    const g = (date: string, opponent: string, line: string) => ({ date, opponent, line });
    const log = [g("2026-11-20", "Briar Point", "PTS 10"), g("2026-11-24", "Stonegate", "PTS 18"), g("2026-11-28", "Seaview", "PTS 12")];
    expect(mergeGameLines(log, [g("2026-12-01", "Linden", "PTS 24")]).map((game) => game.line)).toEqual(["PTS 24", "PTS 12", "PTS 18", "PTS 10"]);
    expect(mergeGameLines(log, [g("2026-11-24", "stonegate", "PTS 19"), g("2026-11-24", "Stonegate ", "REB 9")]).map((game) => game.line)).toEqual([
      "PTS 12",
      "PTS 19",
      "REB 9",
      "PTS 10",
    ]);
    // New lines without dates can't be matched to saved games: they replace them.
    expect(mergeGameLines(log, [g("", "Linden", "PTS 24")])).toEqual([g("", "Linden", "PTS 24")]);
    expect(mergeGameLines(log, [])).toEqual(log);
  });

  it("merged game lines keep the newest 60", () => {
    const g = (day: number) => ({
      date: `2026-${String(Math.floor(day / 28) + 1).padStart(2, "0")}-${String((day % 28) + 1).padStart(2, "0")}`,
      opponent: "Seaview",
      line: `PTS ${day}`,
    });
    const saved = Array.from({ length: 60 }, (_, i) => g(i));
    const merged = mergeGameLines(saved, [g(70)]);
    expect(merged).toHaveLength(60);
    expect(merged[0].line).toBe("PTS 70");
    expect(merged.at(-1)!.line).toBe("PTS 1");
  });

  it("game lines stop at 60", () => {
    const lines = noLines();
    for (let i = 0; i < 70; i++)
      addStatLine(
        lines,
        { name: null, scope: "game", columns: ["PTS"], rows: [] },
        { ...row("3", "A", "B", [String(i)]), date: "2026-12-01", opponent: "Seaview" },
      );
    expect(lines.game_lines).toHaveLength(60);
  });

  it("a stat line has only the printed cells", () => {
    expect(statLine({ name: null, scope: "season", columns: ["PTS", "REB", "AST"], rows: [] }, row("1", "A", "B", ["17.7", null, "6.0"]))).toBe(
      "PTS 17.7, AST 6.0",
    );
    expect(statLine({ name: "Passing", scope: "season", columns: ["CMP"], rows: [] }, row("1", "A", "B", [null]))).toBeNull();
  });

  it("brothers wearing the same number each keep their own stats", () => {
    const files = cleanReadFiles([
      rosterFile(0, [player("7", "Owen", "Harrow"), player("7", "Wesley", "Harrow")]),
      statsFile(1, [row("7", "Wesley", "Harrow", ["3", "12", null]), row("7", "Owen", "Harrow", ["20", "140", "2"])]),
    ]);
    const planned = planFirstTeam(choice, files);
    if (!planned.ok) throw new Error("no plan");
    expect(planned.plan.players.map((p) => p.season_lines)).toEqual([["Rushing: ATT 20, YDS 140, TD 2"], ["Rushing: ATT 3, YDS 12"]]);
  });

  it("a one-name player is saved as a last name only", () => {
    const planned = planFirstTeam(choice, cleanReadFiles([rosterFile(0, [player("12", "Neymar", "")])]));
    if (!planned.ok) throw new Error("no plan");
    expect(planned.plan.players[0]).toMatchObject({ first_name: null, last_name: "Neymar" });
  });

  it("says when schedule games couldn't be saved", () => {
    const files = cleanReadFiles([
      {
        ...rosterFile(0, [player("1", "A", "B")]),
        schedule: [
          { date: "TBA", opponent: "St. Brendan", score: null, site: "home", league: true },
          { date: null, opponent: "Mesa Grande", score: null, site: "home", league: true },
        ],
      },
    ]);
    const planned = planFirstTeam(choice, files);
    if (!planned.ok) throw new Error("no plan");
    expect(planned.plan.board.notes).toEqual(["2 games weren't saved to the schedule: the file didn't give a date."]);
  });

  it("reads a score from the team's side: the winner's score is printed first", () => {
    expect(parseScore("(FFW) 31 - 6")).toEqual({ team: 31, opponent: 6 });
    expect(parseScore("W34-21")).toEqual({ team: 34, opponent: 21 });
    expect(parseScore("Wilson 3-1")).toBeNull();
    expect(parseScore("W 35-14")).toEqual({ team: 35, opponent: 14 });
    expect(parseScore("(L) 45 - 22")).toEqual({ team: 22, opponent: 45 });
    expect(parseScore("L, 74-52")).toEqual({ team: 52, opponent: 74 });
    expect(parseScore("Preview Game")).toBeNull();
    expect(parseScore(null)).toBeNull();
  });

  it("a game without a date isn't kept", () => {
    expect(scheduleRow({ date: "2026-13-40", opponent: "X", score: null, site: "home", league: null }, "2026-27")).toEqual([]);
    expect(scheduleRow({ date: "2026-10-02", opponent: "X", score: null, site: "neutral", league: null }, "2026-27")).toEqual([
      { game_date: "2026-10-02", opponent: "X", site: "N", team_score: null, opponent_score: null, is_league: false },
    ]);
  });

  it("keeps a MaxPreps game with no year and no home or away mark (Jed, Dec 7)", () => {
    expect(scheduleRow({ date: "11/20", opponent: "X", score: null, site: null, league: null }, "2026-27")).toMatchObject([
      { game_date: "2026-11-20", site: "N" },
    ]);
    expect(gameDate("1/5", "2026-27")).toBe("2027-01-05");
    expect(gameDate("Fri, Jan 5", "2026-27")).toBe("2027-01-05");
    expect(gameDate("Fri. 11/20, 7:00pm", "2026-27")).toBe("2026-11-20");
    expect(gameDate("11/20/25", "2026-27")).toBe("2025-11-20");
    expect(gameDate("2/30", "2026-27")).toBeNull();
    expect(gameDate("TBA", "2026-27")).toBeNull();
    expect(gameDate(null, "2026-27")).toBeNull();
  });

  it("the team choice: never HS in the name, a known sport, the season filled in", () => {
    expect(cleanTeamChoice({ name: "Lakeview High School", mascot: " Lakers ", sport: "football", season: "" }, new Date("2026-12-01"))).toEqual({
      name: "Lakeview",
      mascot: "Lakers",
      sport: "football",
      season: "2026-27",
    });
    expect(cleanTeamChoice({ name: "Lakeview", mascot: "", sport: "football" })).toBeNull();
    expect(cleanTeamChoice({ name: "Lakeview", mascot: "Lakers", sport: "curling" })).toBeNull();
    expect(cleanTeamChoice({ name: "HS", mascot: "Lakers", sport: "football" })).toBeNull();
  });

  it("what the browser sends back is checked again: junk is dropped, long text is cut", () => {
    const files = cleanReadFiles([null, "x", { index: 3, kinds: ["roster"], team: {}, players: [player("1", "A".repeat(500), "B")], stats: [], schedule: [] }]);
    expect(files).toHaveLength(1);
    expect(files[0].index).toBe(3);
    expect(files[0].answer.players[0].first.length).toBeLessThanOrEqual(120);
  });
});
