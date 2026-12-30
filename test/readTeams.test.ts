import { describe, expect, it } from "vitest";
import { cleanReadFiles, planFirstTeam } from "@/lib/firstTeam";
import { teamsIn } from "@/lib/readTeams";
import { CHECK_00, FROM_STATS, fromStatsNotes } from "@/lib/rosterFromStats";
import { planTeamUpdate, type SavedPlayer } from "@/lib/teamUpdate";
import { normalizeAnswer } from "@/lib/upload/normalize";

// Dec 30: two teams in one upload, whether in one file or two, and one roster over several photos. The second team
// and the second photo used to vanish without a word. Every name is made up.

const LAST = [
  "Ashdown",
  "Bellweather",
  "Drummond",
  "Ellsworth",
  "Fennimore",
  "Inverness",
  "Jesperson",
  "Lockhart",
  "Montague",
  "Quarrington",
  "Underhill",
  "Yarborough",
];
const people = (numbers: number[], from = 0, extra: object = {}) =>
  numbers.map((number, i) => ({ number: String(number), first: "Corwin", last: LAST[(from + i) % LAST.length], position: "G", ...extra }));
const team = (school: string, mascot = "", extra: object = {}) => ({
  school,
  mascot,
  level: null,
  sport: "Basketball",
  sport_code: "basketball",
  season: "",
  ...extra,
});
const file = (index: number, raw: object) => ({
  index,
  answer: normalizeAnswer({ kinds: ["roster"], team: team(""), players: [], stats: [], schedule: [], ...raw })!,
});
const statsOf = (players: { number: string; first: string; last: string }[], extra: object = {}) => ({
  name: "",
  scope: "season",
  columns: ["PTS"],
  rows: players.map(({ number, first, last }) => ({ number, first, last, date: "", opponent: "", values: ["9"] })),
  ...extra,
});
const names = (files: ReturnType<typeof file>[]) => teamsIn(files).map((one) => [one.team.school, one.players.length, one.from]);

describe("the teams in an upload", () => {
  const both = file(0, {
    team: team("Tamarack Ridge", "Timberwolves"),
    other_teams: [{ school: "Quillfeather Prep", mascot: "Herons", level: null, color: "" }],
    players: [...people([1, 2, 3, 4, 5]), ...people([1, 3, 11, 12, 13], 5, { team: 1 })],
  });

  it("two teams in one file are two teams, each with its own players", () => {
    const teams = teamsIn([both]);
    expect(teams.map((one) => [one.team.school, one.team.mascot])).toEqual([
      ["Tamarack Ridge", "Timberwolves"],
      ["Quillfeather Prep", "Herons"],
    ]);
    expect(teams.map((one) => one.players.map((player) => player.number))).toEqual([
      ["1", "2", "3", "4", "5"],
      ["1", "3", "11", "12", "13"],
    ]);
  });

  it("a team it names but lists no one for isn't one", () => {
    const schedule = file(0, {
      team: team("Tamarack Ridge"),
      other_teams: [{ school: "Quillfeather Prep", mascot: "", level: null, color: "" }],
      players: people([1, 2]),
    });
    expect(names([schedule])).toEqual([["Tamarack Ridge", 2, "roster"]]);
  });

  it("two rosters dropped together are two teams", () => {
    expect(
      names([
        file(0, { team: team("Tamarack Ridge"), players: people([1, 2, 3]) }),
        file(1, { team: team("Quillfeather Prep"), players: people([1, 2, 4], 5) }),
      ]),
    ).toEqual([
      ["Tamarack Ridge", 3, "roster"],
      ["Quillfeather Prep", 3, "roster"],
    ]);
  });

  it("JV and varsity in one upload are two teams", () => {
    const [varsity, jv] = ["varsity", "jv"].map((level, i) => file(i, { team: team("Tamarack Ridge", "", { level }), players: people([1, 2, 3], i * 5) }));
    expect(names([varsity, jv])).toHaveLength(2);
  });

  it("one roster over two photos is one team with everyone", () => {
    const first = file(0, { team: team("Tamarack Ridge"), players: people([1, 2, 3, 4, 5]) });
    const second = file(1, { players: people([10, 11, 12], 5) });
    expect(names([first, second])).toEqual([["Tamarack Ridge", 8, "roster"]]);
  });

  it("the same roster twice is one team, once", () => {
    const roster = { team: team("Tamarack Ridge"), players: people([1, 2, 3, 4, 5]) };
    expect(names([file(0, roster), file(1, roster)])).toEqual([["Tamarack Ridge", 5, "roster"]]);
  });

  it("two photos with no team name that wear the same numbers aren't one roster", () => {
    expect(names([file(0, { players: people([1, 2, 3, 4, 5]) }), file(1, { players: people([1, 2, 3, 4, 6], 5) })])).toHaveLength(2);
  });

  it("stats and a schedule go with the team they're about, by name or by who's in them", () => {
    const [home, away] = [people([1, 2, 3, 4, 5]), people([1, 2, 3, 4, 6], 5)];
    const teams = teamsIn([
      file(0, { team: team("Quillfeather Prep"), players: away }),
      file(1, { team: team("Tamarack Ridge"), players: home }),
      file(2, { kinds: ["stats"], stats: [statsOf(home)] }),
      file(3, {
        kinds: ["schedule"],
        team: team("Tamarack Ridge"),
        schedule: [{ date: "2026-12-30", opponent: "Quillfeather Prep", score: "", site: "home", league: null }],
      }),
    ]);
    expect(teams.map((one) => [one.team.school, one.files.length])).toEqual([
      ["Quillfeather Prep", 1],
      ["Tamarack Ridge", 3],
    ]);
  });

  it("another team's stats can start that team, and says they came from stats", () => {
    expect(
      names([
        file(0, { team: team("Tamarack Ridge"), players: people([1, 2, 3]) }),
        file(1, { kinds: ["stats"], team: team("Quillfeather Prep"), stats: [statsOf(people([1, 2, 3, 4, 5], 5))] }),
      ]),
    ).toEqual([
      ["Tamarack Ridge", 3, "roster"],
      ["Quillfeather Prep", 5, "stats"],
    ]);
  });

  it("stats over two files name everyone in either", () => {
    const [batting, pitching] = [people([1, 2, 3, 4, 5]), people([4, 5, 6, 7], 3)];
    expect(
      names([
        file(0, { kinds: ["stats"], team: team("Tamarack Ridge"), stats: [statsOf(batting)] }),
        file(1, { kinds: ["stats"], team: team("Tamarack Ridge"), stats: [statsOf(pitching)] }),
      ]),
    ).toEqual([["Tamarack Ridge", 7, "stats"]]);
  });
});

const sent = (files: ReturnType<typeof file>[]) =>
  cleanReadFiles(JSON.parse(JSON.stringify(files.map(({ index, answer }) => ({ index, ok: true, ...answer })))));
const choice = { name: "Tamarack Ridge", mascot: "Timberwolves", sport: "basketball" as const, season: "2026-27" };

describe("saving", () => {
  it("a new team gets every page of its roster", () => {
    const files = [file(0, { team: team("Tamarack Ridge"), players: people([1, 2, 3, 4, 5]) }), file(1, { players: people([10, 11, 12], 5) })];
    const planned = planFirstTeam(choice, sent(files));
    expect(planned.ok && planned.plan.players.map((player) => player.jersey)).toEqual(["1", "2", "3", "4", "5", "10", "11", "12"]);
    expect(planned.ok && planned.plan.board.notes.join()).not.toContain("Only the first roster");
  });

  it("a saved team takes its own half of a two-team file, and says who was left out", () => {
    const both = file(0, {
      team: team("Quillfeather Prep", "Herons"),
      other_teams: [{ school: "Tamarack Ridge", mascot: "Timberwolves", level: null, color: "" }],
      players: [...people([1, 3, 11], 5), ...people([1, 2, 3], 0, { team: 1 })],
    });
    const saved: SavedPlayer[] = [];
    const planned = planTeamUpdate({ school: "Tamarack Ridge", sport: "basketball", color: null }, saved, sent([both]), "replace");
    expect(planned.ok && planned.plan.players?.map((player) => player.last_name)).toEqual(["Ashdown", "Bellweather", "Drummond"]);
    expect(planned.ok && planned.plan.notes.join()).toContain("Quillfeather Prep Herons");
  });

  it("a saved team gets both photos of its roster", () => {
    const files = [file(0, { players: people([1, 2, 3, 4, 5]) }), file(1, { players: people([10, 11, 12], 5) })];
    const planned = planTeamUpdate({ school: "Tamarack Ridge", sport: "basketball", color: null }, [], sent(files), "replace");
    expect(planned.ok && planned.plan.players).toHaveLength(8);
  });
});

describe("a sheet made from stats", () => {
  it("doesn't ask about 00 when it has a 0 as well", () => {
    const both = [
      { number: "00", first: "Tarek", last: "Abernathy" },
      { number: "0", first: "Anselm", last: "Inverness" },
    ];
    expect(fromStatsNotes(both)).toEqual([FROM_STATS]);
    expect(fromStatsNotes(both.slice(0, 1))).toEqual([FROM_STATS, CHECK_00]);
  });
});
