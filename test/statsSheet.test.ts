import { describe, expect, it } from "vitest";
import { cleanReadFiles, planFirstTeam } from "@/lib/firstTeam";
import { liveTeam, type LivePlayer, type LiveTeam, type PlayerSource } from "@/lib/live/board";
import { withStarters } from "@/lib/live/prep/starters";
import { playerNumbers, readLine, readSeason } from "@/lib/live/prep/stats";
import { statRowIsPlayer } from "@/lib/upload/problems";
import { cleanFacts, compose, PART } from "@/lib/yourBoard/compose";
import { fillBlank } from "@/lib/yourBoard/layout";
import { openNumbers, playingTime, restStats } from "@/lib/yourBoard/stats";
import { groupsFor } from "@/lib/yourBoard/who";

// A college stats sheet on a blank template (Jed, Dec 29: rows of players with
// no stats, and not the ones who play). Every player is made up; the columns are
// the ones the sheets print, three of them called AVG.

const COLUMNS = "GP-GS MIN AVG FG-FGA FG% 3FG-FGA 3FG% FT-FTA FT% OFF DEF TOT AVG PF DQ A TO BLK STL PTS AVG".split(" ");
/** number, first, last, starts, minutes and points over ten games. */
const PLAYERS: [string, string, string, number, number, number][] = [
  ["0", "Ada", "Quill", 0, 20, 4],
  ["2", "Bea", "Tarrow", 0, 60, 18],
  ["4", "Cora", "Venn", 10, 280, 99],
  ["5", "Dell", "Marsh", 10, 257, 154],
  ["10", "Edie", "Loomis", 1, 120, 35],
  ["11", "Fay", "Osgood", 9, 260, 103],
  ["21", "Gwen", "Pratt", 9, 240, 96],
  ["23", "Hana", "Ridley", 10, 270, 89],
  ["44", "Iris", "Stroud", 1, 200, 60],
];
const values = (starts: number, min: number, pts: number) =>
  `10-${starts} ${min} ${(min / 10).toFixed(1)} 40-90 .444 10-30 .333 14-17 .824 16 30 46 4.6 12 0 24 21 3 11 ${pts} ${(pts / 10).toFixed(1)}`.split(" ");
const table = (name: string, times = 1) => ({
  name,
  scope: "season",
  columns: COLUMNS,
  rows: PLAYERS.map(([number, first, last, starts, min, pts]) => ({
    number: number.padStart(2, "0"),
    first,
    last,
    date: null,
    opponent: null,
    values: values(starts, min * times, pts * times),
  })),
});
const info = { school: "Lakeview", mascot: "Lakers", level: "varsity", sport: "Basketball", sportCode: "basketball", season: "2026-27" };
const plan = () => {
  const roster = PLAYERS.map(([number, first, last]) => ({
    number,
    first,
    last,
    position: "G",
    grade: "Sr.",
    height: "5-9",
    weight: null,
    pronunciation: null,
    unsure: false,
  }));
  const file = { ok: true, source: "pdf", team: info, players: [], stats: [], schedule: [] };
  const planned = planFirstTeam(
    { name: "Lakeview", mascot: "Lakers", sport: "basketball", season: "2026-27" },
    cleanReadFiles([
      { ...file, index: 0, kinds: ["roster"], players: roster },
      // The league's page first: the season's numbers still win.
      { ...file, index: 1, kinds: ["stats"], stats: [table("Conference Games Only", 0.5), table("Overall Statistics")] },
    ]),
  );
  if (!planned.ok) throw new Error("no plan");
  return planned.plan;
};
const team = (): LiveTeam =>
  liveTeam(
    "home",
    { id: "t", school: "Lakeview", mascot: null, color: null, coach: null, storylines: [] },
    plan().players.map((p, i) => ({ ...p, id: `p${i}`, starter: false, facts: [] }) as unknown as PlayerSource),
    [],
    "basketball",
    null,
  );
const jerseys = (players: readonly { player: LivePlayer }[]) => players.map((p) => p.player.jersey);

describe("a college stats sheet", () => {
  it('puts "05" on the roster\'s #5, and nobody is left out', () => {
    const { players, board } = plan();
    expect(players.every((p) => p.season_lines.length === 2)).toBe(true);
    expect(board.notes).toEqual([]);
  });

  it("keeps #0 and #00, and two people with one last name, apart", () => {
    const row = { number: "05", first: "Dell", last: "Marsh" };
    expect(statRowIsPlayer(row, { number: "5", first: "Dell", last: "Marsh" })).toBe(true);
    expect(statRowIsPlayer(row, { number: "5", first: "Rosa", last: "Marsh" })).toBe(false);
    expect(statRowIsPlayer(row, { number: "15", first: "Dell", last: "Marsh" })).toBe(false);
    expect(statRowIsPlayer({ number: "00", first: null, last: null }, { number: "0", first: "Ada", last: "Quill" })).toBe(false);
    expect(statRowIsPlayer({ number: "05", first: null, last: null }, { number: "5", first: "Dell", last: "Marsh" })).toBe(true);
  });

  it("keeps the whole line, points last, and reads the season before the league's games", () => {
    const marsh = team().players.find((p) => p.last === "Marsh")!;
    expect(marsh.season!.every((line) => line.includes("PTS "))).toBe(true);
    expect(playerNumbers(marsh, "hoops", "basketball").rest.map((c) => `${c?.value} ${c?.label}`)).toEqual(["15.4 PPG", "4.6 RPG", "2.4 APG"]);
    expect(readSeason(marsh.season)[0].table).toBe("Overall Statistics");
    expect(readLine("GP-GS 10-9, MIN 257").cells.get("GS")).toBe("9");
  });

  it("says each number once on an open player", () => {
    const player = team().players.find((p) => p.last === "Marsh")!;
    const more = openNumbers({ player, kind: "hoops" }, { stats: [] }, "basketball").more.map((s) => `${s.label} ${s.value}`);
    expect(more).toContain("MPG 25.7");
    expect(more).toContain("GP 10");
    expect(more.some((s) => /AVG|TOT|^PTS/.test(s))).toBe(false);
  });

  it("starts the five who started, unless anyone was marked", () => {
    const starters = (t: LiveTeam) => t.players.filter((p) => p.starter).map((p) => p.jersey);
    expect(starters(withStarters(team(), "basketball"))).toEqual(["4", "5", "11", "21", "23"]);
    const marked = team();
    marked.players[0].starter = true;
    expect(starters(withStarters(marked, "basketball"))).toEqual(["0"]);
    expect(starters(withStarters(team(), "volleyball"))).toEqual([]);
    expect(starters(withStarters({ ...team(), players: team().players.slice(0, 4) }, "basketball"))).toEqual([]);
  });
});

describe("other sheets", () => {
  const player = (season: string[], id = "x") => ({ ...team().players[0], id, season, lead: [], more: [] }) as LivePlayer;

  it("ranks by minutes a game, however few the total", () => {
    const time = (min: number) => playingTime({ player: player([`GP-GS 10-0, MIN ${min}, AVG ${(min / 10).toFixed(1)}`]), kind: "hoops" }, "basketball");
    expect(time(9)).toBeLessThan(time(80));
  });

  it("finds the starts in whichever table has them", () => {
    const five = [1, 2, 3, 4, 5, 6].map((n) => player(["Rebounding: REB 40, AVG 4.0", `Scoring: GP 10, GS ${n}, MIN 280, PTS 150`], `p${n}`));
    const marked = withStarters({ ...team(), players: five }, "basketball").players.filter((p) => p.starter);
    expect(marked.map((p) => p.id)).toEqual(["p2", "p3", "p4", "p5", "p6"]);
  });

  it("never calls a total a per-game number", () => {
    expect(restStats({ player: player(["PTS 272, REB 90"]), kind: "hoops" }, { stats: [] }, "basketball")).toEqual([
      { label: "PTS", value: "272" },
      { label: "REB", value: "90" },
    ]);
  });
});

describe("a blank template", () => {
  const facts = (parts: object[], shape = "box") =>
    compose(
      cleanFacts({
        sport: "basketball",
        teams: "beside",
        shared: [],
        bar: ["record"],
        parts: parts.map((p) => ({ ...PART, ...p })),
        player: { shape, stats: [], form: "strip", at: "under", bio: [], notes: 1, blanks: [] },
        look: {},
      })!,
    )!;

  it("shows the usual stats when the board prints no labels", () => {
    const player = team().players.find((p) => p.last === "Marsh")!;
    expect(restStats({ player, kind: "hoops" }, { stats: [] }, "basketball").map((s) => `${s.value} ${s.label}`)).toEqual([
      "15.4 PPG",
      "4.6 RPG",
      "2.4 APG",
      ".444 FG%",
      ".333 3P%",
      ".824 FT%",
    ]);
  });

  it("gives the boxes to the starters and the lines to the bench, whoever plays most first", () => {
    const { page } = facts([
      { who: ["START"], row: 0, shown: 2, across: 2 },
      { who: ["BENCH"], row: 1, shown: 10, across: 1, shape: "line" },
      { who: ["START"], row: 2, shown: 3, across: 3 },
    ]);
    const [top, bench, bottom] = groupsFor(page, "a", withStarters(team(), "basketball").players, "basketball", null);
    expect(jerseys(top.players)).toEqual(["4", "5"]);
    expect(jerseys(bottom.players)).toEqual(["11", "21", "23"]);
    expect(jerseys(bench.players)).toEqual(["44", "10", "2", "0"]);
  });

  it("makes bare lines room for stats, and leaves a board that prints stats, and linemen, alone", () => {
    const bare = facts([{ who: ["ALL"], shown: 15, across: 1 }], "name");
    expect(JSON.stringify(bare.page)).toContain('"shape":"name"');
    expect(JSON.stringify(fillBlank(bare).page)).not.toContain('"shape":"name"');
    const labeled = facts([
      { who: ["START"], shown: 5, across: 5, stats: ["PPG"] },
      { who: ["BENCH"], row: 1, shape: "name" },
    ]);
    expect(fillBlank(labeled)).toBe(labeled);
  });
});
