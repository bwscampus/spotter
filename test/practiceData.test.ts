import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { callRateFromLines } from "@/lib/callRate";
import { MAX_STAT_LINE_CHARS, MAX_STAT_LINES } from "@/lib/players";
import data from "@/lib/practice/basketball.json";

// The made-up practice teams (lib/practice/basketball.json) and the 3-minute
// call read against them (docs/practice-script.md, e2e/fixtures/basketball-call.txt).
// The data has to hold together like a real season, and every name the call
// says has to be on a roster, so the fake-microphone test can check the tiles.

type Team = (typeof data.teams)[number];
type Stats = Team["players"][number]["season_stats"];

const [falcons, comets] = data.teams;
const allPlayers = data.teams.flatMap((team) => team.players);

/** Basketball's keys in clean_season_stats (db/migrations/0022): anything else is dropped on save. */
const BASKETBALL_KEYS = [
  "gp",
  "min",
  "pts",
  "fg_made",
  "fg_att",
  "three_made",
  "three_att",
  "ft_made",
  "ft_att",
  "oreb",
  "dreb",
  "reb",
  "ast",
  "stl",
  "blk",
  "tov",
  "pf",
];

const one = (n: number) => (Math.round(n * 10) / 10).toFixed(1);

/** The two lines each player carries: per game, then shooting totals, the way an uploaded sheet reads. */
function linesFor(s: Stats): string[] {
  return [
    `PPG ${one(s.pts / s.gp)}, RPG ${one(s.reb / s.gp)}, APG ${one(s.ast / s.gp)}, SPG ${one(s.stl / s.gp)}, BPG ${one(s.blk / s.gp)}`,
    `GP ${s.gp}, FGM ${s.fg_made}, FGA ${s.fg_att}, 3PM ${s.three_made}, 3PA ${s.three_att}, FTM ${s.ft_made}, FTA ${s.ft_att}, TO ${s.tov}`,
  ];
}

describe("practice teams", () => {
  it("are two made-up boys varsity basketball teams for 2026-27, with a color each", () => {
    expect(data.teams.map((team) => `${team.roster.school} ${team.roster.mascot}`)).toEqual(["Ashford Glen Falcons", "Kettle Creek Comets"]);
    for (const team of data.teams) {
      expect(team.roster).toMatchObject({ sport: "basketball", gender: "boys", level: "varsity", season: "2026-27" });
      expect(team.roster.primary_color).toMatch(/^#[0-9a-f]{6}$/);
      expect(team.players).toHaveLength(14);
      expect(team.players.filter((player) => player.starter)).toHaveLength(5);
    }
  });

  it("keeps jerseys as text, unique on each team, with a 0 and a 00", () => {
    for (const team of data.teams) {
      const jerseys = team.players.map((player) => player.jersey);
      expect(new Set(jerseys).size).toBe(jerseys.length);
      for (const jersey of jerseys) expect(jersey).toMatch(/^\d{1,2}$/);
    }
    const jersey = (no: string) => falcons.players.find((player) => player.jersey === no)?.last_name;
    expect(jersey("0")).toBe("Pruitt");
    expect(jersey("00")).toBe("Nwachukwu");
  });

  it("has two players who share a last name, one on each team", () => {
    const carters = allPlayers.filter((player) => player.last_name === "Carter");
    expect(carters.map((player) => player.first_name)).toEqual(["Isaiah", "Darius"]);
    const lastNames = allPlayers.map((player) => player.last_name);
    expect(lastNames.length - new Set(lastNames).size).toBe(1);
  });

  it("gives every hard-to-say name a pronunciation", () => {
    const hard = ["Nwachukwu", "Przybylski", "Kowalczyk", "Thao", "Nguyen", "Tuipulotu", "Echeverria", "Szczepanski", "Radovanovic", "Boateng"];
    for (const last of hard) {
      const player = allPlayers.find((p) => p.last_name === last);
      expect(player?.pronunciations.length, last).toBeGreaterThan(0);
    }
  });

  it("keeps each player's facts to five, each 1 to 80 characters (0029)", () => {
    for (const player of allPlayers) {
      expect(player.facts.length).toBeLessThanOrEqual(5);
      for (const fact of player.facts) expect(fact.length).toBeGreaterThanOrEqual(1);
      for (const fact of player.facts) expect(fact.length).toBeLessThanOrEqual(80);
    }
  });
});

describe("practice season stats", () => {
  it("use only the keys clean_season_stats keeps, as whole numbers", () => {
    for (const player of allPlayers) {
      for (const [key, value] of Object.entries(player.season_stats)) {
        expect(BASKETBALL_KEYS, key).toContain(key);
        expect(Number.isInteger(value) && value >= 0, `${player.last_name} ${key}`).toBe(true);
      }
    }
  });

  it("add up: points from the shots, rebounds from both ends, makes no more than tries", () => {
    for (const player of allPlayers) {
      const s = player.season_stats;
      expect(s.pts, player.last_name).toBe(2 * (s.fg_made - s.three_made) + 3 * s.three_made + s.ft_made);
      expect(s.reb).toBe(s.oreb + s.dreb);
      expect(s.fg_made).toBeLessThanOrEqual(s.fg_att);
      expect(s.three_made).toBeLessThanOrEqual(s.fg_made);
      expect(s.three_att).toBeLessThanOrEqual(s.fg_att);
      expect(s.ft_made).toBeLessThanOrEqual(s.ft_att);
      expect(s.gp).toBeGreaterThanOrEqual(1);
      expect(s.gp).toBeLessThanOrEqual(4);
    }
  });

  it("fill each team's minutes and match its scores in the four games played", () => {
    for (const team of data.teams) {
      const played = team.schedule.filter((game) => game.team_score !== null);
      expect(played).toHaveLength(4);
      expect(team.players.reduce((sum, player) => sum + player.season_stats.min, 0)).toBe(played.length * 5 * 32);
      expect(team.players.reduce((sum, player) => sum + player.season_stats.pts, 0)).toBe(played.reduce((sum, game) => sum + (game.team_score ?? 0), 0));
      for (const player of team.players) expect(player.season_stats.gp).toBeLessThanOrEqual(played.length);
    }
  });

  it("are written as stat lines the app can read, within its limits", () => {
    for (const player of allPlayers) {
      expect(player.season_lines).toEqual(linesFor(player.season_stats));
      expect(player.season_lines.length).toBeLessThanOrEqual(MAX_STAT_LINES);
      for (const line of player.season_lines) expect(line.length).toBeLessThanOrEqual(MAX_STAT_LINE_CHARS);
    }
    const rate = (last: string) => callRateFromLines("basketball", allPlayers.find((player) => player.last_name === last)?.season_lines ?? []);
    expect(rate("Pruitt")).toBeGreaterThan(rate("Brooks"));
    expect(rate("Brooks")).toBeGreaterThan(0);
  });
});

describe("practice schedules", () => {
  it("fit set_schedule (0020): dated in order, at most 80 games, scores both or neither", () => {
    for (const team of data.teams) {
      expect(team.schedule.length).toBeLessThanOrEqual(80);
      const dates = team.schedule.map((game) => game.game_date);
      expect([...dates].sort()).toEqual(dates);
      expect(new Set(dates).size).toBe(dates.length);
      for (const game of team.schedule) {
        expect(["H", "A", "N"]).toContain(game.site);
        expect(game.opponent.trim().length).toBeGreaterThan(0);
        expect(game.team_score === null).toBe(game.opponent_score === null);
        if (game.team_score !== null) expect(game.game_date <= team.stats_as_of).toBe(true);
        else expect(game.game_date > team.stats_as_of).toBe(true);
      }
    }
  });

  it("show both meetings on both teams' schedules, home and away swapped", () => {
    const meetings = falcons.schedule.filter((game) => game.opponent === comets.roster.school);
    expect(meetings).toHaveLength(2);
    for (const game of meetings) {
      const other = comets.schedule.find((g) => g.game_date === game.game_date);
      expect(other).toMatchObject({ opponent: falcons.roster.school, site: game.site === "H" ? "A" : "H", is_league: true });
    }
    expect(comets.schedule.filter((game) => game.opponent === falcons.roster.school)).toHaveLength(2);
  });

  it("put the practice game on the home team's schedule as a home game", () => {
    const home = data.teams.find((team) => team.key === data.matchup.home);
    expect(home?.schedule.find((game) => game.game_date === data.matchup.game_date)?.site).toBe("H");
  });
});

// -----------------------------------------------------------------------------
// The call
// -----------------------------------------------------------------------------

const txt = readFileSync(new URL("../e2e/fixtures/basketball-call.txt", import.meta.url), "utf8");
const md = readFileSync(new URL("../docs/practice-script.md", import.meta.url), "utf8");

/** What the Mac voice says: the script's lines without its pauses. */
const spoken = txt
  .split("\n")
  .map((line) => line.replace(/\[\[slnc \d+\]\]/g, "").trim())
  .filter(Boolean);
const call = spoken.join(" ");

const ONES = [
  "zero",
  "one",
  "two",
  "three",
  "four",
  "five",
  "six",
  "seven",
  "eight",
  "nine",
  "ten",
  "eleven",
  "twelve",
  "thirteen",
  "fourteen",
  "fifteen",
  "sixteen",
  "seventeen",
  "eighteen",
  "nineteen",
];
const TENS = ["", "", "twenty", "thirty", "forty", "fifty"];
function jerseyFromWords(words: string): string {
  if (words === "double zero") return "00";
  const [tens, ones] = words.split("-");
  if (ones === undefined) return ONES.includes(tens) ? String(ONES.indexOf(tens)) : String(TENS.indexOf(tens) * 10);
  return String(TENS.indexOf(tens) * 10 + ONES.indexOf(ones));
}

/** Capitalised words in the call that aren't player names: teams, places and plain English. */
const NOT_NAMES = new Set(
  (
    "Good Falcon Gym Ashford Glen The Falcons Kettle Creek Comets Both Your For At And Here's Jab Three He We're Bucket Five " +
    "He's Layup Rebound Outlet Ten Carters We'll Two Free Sixty Putback Tied Sixty-two Number Clears Jumper Drives Goes He'll " +
    "Sixty-five Long No It's"
  ).split(" "),
);

describe("the practice call", () => {
  it("is the same in the doc and in the recording's script", () => {
    const section = md.slice(md.indexOf("## The call"));
    const paragraphs = section
      .split("\n")
      .map((line) => line.trim())
      .filter((line) => line && !line.startsWith("#"));
    expect(paragraphs).toEqual(spoken);
  });

  it("starts with three seconds of silence for the microphone to open", () => {
    expect(txt.startsWith("[[slnc 3000]]")).toBe(true);
  });

  it("only says names that are on a roster, and every hard name", () => {
    const names = new Set(allPlayers.flatMap((player) => [player.first_name, player.last_name]));
    const unknown = [...new Set(call.match(/\b[A-Z][A-Za-z'-]*/g) ?? [])].filter((word) => !names.has(word) && !NOT_NAMES.has(word));
    expect(unknown).toEqual([]);
    for (const last of ["Nwachukwu", "Przybylski", "Kowalczyk", "Thao", "Nguyen", "Tuipulotu", "Echeverria", "Szczepanski", "Radovanovic", "Boateng"]) {
      expect(call, last).toContain(last);
    }
    expect(call).toContain("Isaiah Carter");
    expect(call).toContain("Darius Carter");
  });

  it("puts the scoring word before the name, and the name is on a roster", () => {
    const calls = [...call.matchAll(/\b(Bucket|Three|And one|Layup|Jumper|Putback), ([A-Z][a-z]+(?: [A-Z][a-z]+)?)!/g)];
    expect(calls.length).toBeGreaterThanOrEqual(12);
    const full = new Set(allPlayers.map((player) => `${player.first_name} ${player.last_name}`));
    const lasts = new Set(allPlayers.map((player) => player.last_name));
    for (const [, , name] of calls) expect(full.has(name) || lasts.has(name), name).toBe(true);
    expect(calls.map(([, word]) => word)).toEqual(expect.arrayContaining(["Bucket", "Three", "And one"]));
  });

  it("cues only jersey numbers that belong to exactly one player across both teams, said next to that player", () => {
    const cues = [...call.matchAll(/\b(?:[Nn]umber ([a-z]+(?:-[a-z]+)?)|(double zero))\b/g)];
    expect(cues.length).toBeGreaterThanOrEqual(8);
    const jerseys = new Set<string>();
    for (const cue of cues) {
      const jersey = jerseyFromWords(cue[1] ?? cue[2]);
      jerseys.add(jersey);
      const owners = allPlayers.filter((player) => player.jersey === jersey);
      expect(owners, `number ${jersey}`).toHaveLength(1);
      const after = call.slice(cue.index, (cue.index ?? 0) + 80);
      expect(after, `number ${jersey}`).toContain(owners[0].last_name);
    }
    expect(jerseys).toContain("0");
    expect(jerseys).toContain("00");
  });
});
