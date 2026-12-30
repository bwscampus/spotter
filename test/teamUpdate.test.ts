import { describe, expect, it } from "vitest";
import { cleanReadFiles, type ScheduleRow } from "@/lib/firstTeam";
import { planTeamUpdate, type SavedPlayer } from "@/lib/teamUpdate";

// A file dropped on a team's own page (lib/teamUpdate.ts): a new roster or an
// add-on (Jed, Dec 1), stats on their players, a schedule, and another team's
// file left out. Every name is made up.

const team = { school: "Lakeview", sport: "football", color: null };

const saved = (jersey: string, first: string, last: string, extra: Partial<SavedPlayer> = {}): SavedPlayer => ({
  jersey,
  first_name: first,
  last_name: last,
  position: "QB",
  grade: "Sr.",
  height: null,
  weight: null,
  pronunciations: [],
  spoken_forms: [],
  spot_mode: "normal",
  season_stats: null,
  season_lines: [],
  stats_as_of: null,
  heard_as: [],
  facts: [],
  starter: false,
  career_lines: [],
  game_lines: [],
  hometown: null,
  bats: null,
  throws: null,
  extra: null,
  ...extra,
});

const read = (number: string, first: string, last: string, extra: Record<string, unknown> = {}) => ({
  number,
  first,
  last,
  position: "WR",
  grade: "Jr.",
  height: "6'0\"",
  weight: "175",
  pronunciation: null,
  unsure: false,
  ...extra,
});

const file = (index: number, kinds: string[], extra: Record<string, unknown> = {}, school = "Lakeview") => ({
  index,
  kinds,
  team: { school, mascot: "Lakers", level: "varsity", sport: "Football", sportCode: "football", season: "2026-27", color: "#1d4e89" },
  players: [],
  stats: [],
  schedule: [],
  ...extra,
});

const okafor = saved("0", "Marcus", "Okafor", {
  pronunciations: ["oh-KAH-for"],
  facts: ["Three-year starter"],
  season_lines: ["Passing: YDS 1,412"],
  starter: true,
});
const harrow = saved("7", "Owen", "Harrow", { facts: ["Team captain"] });

describe("a roster on a team that has players", () => {
  it("as a new roster: the team becomes the file's players, each keeping what was added by hand, and says who was removed", () => {
    const files = cleanReadFiles([file(0, ["roster"], { players: [read("0", "Marcus", "Okafor"), read("22", "Isaiah", "Ferreira")] })]);
    const planned = planTeamUpdate(team, [okafor, harrow], files, "replace");
    if (!planned.ok) throw new Error(planned.code);
    const { players, notes, rosterChanged, statsChanged, color } = planned.plan;
    expect(players!.map((p) => p.last_name)).toEqual(["Okafor", "Ferreira"]);
    expect(players![0]).toMatchObject({
      position: "WR",
      pronunciations: ["oh-KAH-for"],
      facts: ["Three-year starter"],
      season_lines: ["Passing: YDS 1,412"],
      starter: true,
    });
    expect(players![1]).toMatchObject({ facts: [], pronunciations: [], starter: false });
    expect(notes).toContain("Not in the new roster, so taken off: #7 Owen Harrow.");
    expect([rosterChanged, statsChanged]).toEqual([true, false]);
    // The team had no color: the file's is used.
    expect(color).toBe("#1d4e89");
  });

  it("as an add-on: everyone stays, a match is updated, the rest are added at the end", () => {
    const files = cleanReadFiles([file(0, ["roster"], { players: [read("7", "Owen", "Harrow", { grade: "Sr." }), read("44", "Theo", "Marchand")] })]);
    const planned = planTeamUpdate({ ...team, color: "#000000" }, [okafor, harrow], files, "add");
    if (!planned.ok) throw new Error(planned.code);
    expect(planned.plan.players!.map((p) => p.last_name)).toEqual(["Okafor", "Harrow", "Marchand"]);
    expect(planned.plan.players![1]).toMatchObject({ grade: "Sr.", position: "WR", facts: ["Team captain"] });
    expect(planned.plan.color).toBeNull();
  });

  it("brothers sharing a number stay two people, each with their own extras", () => {
    const owen = saved("7", "Owen", "Harrow", { pronunciations: ["HAIR-oh"], facts: ["Team captain"] });
    // Added: Wesley is a new player, not Owen renamed.
    const add = planTeamUpdate(team, [owen], cleanReadFiles([file(0, ["roster"], { players: [read("7", "Wesley", "Harrow")] })]), "add");
    if (!add.ok) throw new Error(add.code);
    expect(add.plan.players!.map((p) => [p.first_name, p.facts])).toEqual([
      ["Owen", ["Team captain"]],
      ["Wesley", []],
    ]);
    // A new roster listing Wesley before Owen: each keeps his own extras.
    const wesley = saved("7", "Wesley", "Harrow", { facts: ["Freshman starter"] });
    const replace = planTeamUpdate(
      team,
      [owen, wesley],
      cleanReadFiles([file(0, ["roster"], { players: [read("7", "Wesley", "Harrow"), read("7", "Owen", "Harrow")] })]),
      "replace",
    );
    if (!replace.ok) throw new Error(replace.code);
    expect(replace.plan.players!.map((p) => [p.first_name, p.facts, p.pronunciations])).toEqual([
      ["Wesley", ["Freshman starter"], []],
      ["Owen", ["Team captain"], ["HAIR-oh"]],
    ]);
  });

  it("a name the engine couldn't read clearly is noted", () => {
    const files = cleanReadFiles([file(0, ["roster"], { players: [read("3", "Kenji", "Albright", { unsure: true })] })]);
    const planned = planTeamUpdate(team, [], files, "replace");
    if (!planned.ok) throw new Error(planned.code);
    expect(planned.plan.notes).toContain("One name was hard to read: check its spelling.");
  });
});

describe("a college roster's high schools (Jed, Dec 8)", () => {
  it("joins a new player's facts, and a saved player's once, never over a fact the announcer wrote", () => {
    const files = cleanReadFiles([
      file(0, ["roster"], {
        players: [read("7", "Owen", "Harrow", { high_school: "Lincoln" }), read("44", "Theo", "Marchand", { high_school: "Central High School" })],
      }),
    ]);
    const planned = planTeamUpdate({ ...team, color: "#000000" }, [harrow], files, "add");
    if (!planned.ok) throw new Error(planned.code);
    expect(planned.plan.players![0].facts).toEqual(["Team captain", "Lincoln HS"]);
    expect(planned.plan.players![1].facts).toEqual(["Central High School"]);
    const again = planTeamUpdate({ ...team, color: "#000000" }, planned.plan.players!, files, "add");
    if (!again.ok) throw new Error(again.code);
    expect(again.plan.players![0].facts).toEqual(["Team captain", "Lincoln HS"]);
  });

  it("a school named Prep or Academy isn't added twice by a second upload", () => {
    const files = cleanReadFiles([file(0, ["roster"], { players: [read("7", "Owen", "Harrow", { high_school: "St. Mary's Prep" })] })]);
    const first = planTeamUpdate({ ...team, color: "#000000" }, [harrow], files, "add");
    if (!first.ok) throw new Error(first.code);
    const second = planTeamUpdate({ ...team, color: "#000000" }, first.plan.players!, files, "add");
    if (!second.ok) throw new Error(second.code);
    expect(second.plan.players![0].facts).toEqual(["Team captain", "St. Mary's Prep"]);
  });

  it("a roster that gives none leaves the facts as they were", () => {
    const files = cleanReadFiles([file(0, ["roster"], { players: [read("7", "Owen", "Harrow")] })]);
    const planned = planTeamUpdate({ ...team, color: "#000000" }, [harrow], files, "add");
    if (!planned.ok) throw new Error(planned.code);
    expect(planned.plan.players![0].facts).toEqual(["Team captain"]);
  });
});

describe("stats and schedules", () => {
  it("stats go on their players and replace only those players' lines; a name not on the team is noted", () => {
    const files = cleanReadFiles([
      file(0, ["stats"], {
        stats: [
          {
            name: "Passing",
            columns: ["YDS", "TD"],
            rows: [
              { number: "0", first: "Marcus", last: "Okafor", values: ["1,600", "16"] },
              { number: "40", first: "Jordyn", last: "Achebe", values: ["12", null] },
            ],
          },
        ],
      }),
    ]);
    const planned = planTeamUpdate(team, [okafor, harrow], files, "replace");
    if (!planned.ok) throw new Error(planned.code);
    expect(planned.plan.players!.map((p) => p.season_lines)).toEqual([["Passing: YDS 1,600, TD 16"], []]);
    expect(planned.plan.players![0].facts).toEqual(["Three-year starter"]);
    expect([planned.plan.rosterChanged, planned.plan.statsChanged]).toEqual([false, true]);
    expect(planned.plan.notes).toContain("#40 Jordyn Achebe is in the stats but not on the team.");
  });

  // Jed, Dec 29: a season's stats sheet lists the games already played, and it took the place of the schedule dropped with it.
  const played = [
    { date: "2026-11-07", opponent: "MESA GRANDE", score: "W 68-52", site: "home", league: true },
    { date: "2026-12-06", opponent: "Pine Hollow", score: "L 51-57", site: "away", league: false },
  ];
  const season = [
    { date: "2026-11-07", opponent: "Mesa Grande Academy", score: "W, 68-52", site: "home", league: null },
    { date: "2026-12-04", opponent: "Pine Hollow", score: null, site: "away", league: null },
    { date: "2026-12-30", opponent: "Red Rock", score: null, site: "home", league: null },
    { date: "2027-01-02", opponent: "Mesa Grande Academy", score: null, site: "away", league: null },
  ];
  const JOINED: ScheduleRow[] = [
    { game_date: "2026-11-07", opponent: "Mesa Grande Academy", site: "H", team_score: 68, opponent_score: 52, is_league: true },
    { game_date: "2026-12-06", opponent: "Pine Hollow", site: "A", team_score: 51, opponent_score: 57, is_league: false },
    { game_date: "2026-12-30", opponent: "Red Rock", site: "H", team_score: null, opponent_score: null, is_league: false },
    { game_date: "2027-01-02", opponent: "Mesa Grande Academy", site: "A", team_score: null, opponent_score: null, is_league: false },
  ];

  it("a stats sheet's games never stand in for the season's: dropped together, in either order, or one after the other", () => {
    const stats = file(0, ["stats", "schedule"], { schedule: played });
    const full = file(1, ["schedule"], { schedule: season });
    for (const files of [
      [stats, full],
      [full, stats],
    ]) {
      const planned = planTeamUpdate(team, [okafor], cleanReadFiles(files), "replace");
      expect(planned.ok && planned.plan.schedule).toEqual(JOINED);
    }
    const before = planTeamUpdate(team, [okafor], cleanReadFiles([full]), "replace");
    if (!before.ok) throw new Error(before.code);
    const after = planTeamUpdate({ ...team, schedule: before.plan.schedule! }, [okafor], cleanReadFiles([stats]), "replace");
    expect(after.ok && after.plan.schedule).toEqual(JOINED);
  });

  it("last season's stats leave this season's schedule alone, with or without a year on their dates", () => {
    const old = [
      { date: "11/10", opponent: "Mesa Grande", score: "L 40-61", site: "home", league: true },
      { date: "12/28", opponent: "Red Rock", score: "W 60-50", site: "away", league: false },
      { date: "1/5", opponent: "Mesa Grande", score: "W 58-41", site: "away", league: true },
    ];
    const yearless = planTeamUpdate({ ...team, schedule: JOINED }, [okafor], cleanReadFiles([file(0, ["stats", "schedule"], { schedule: old })]), "replace");
    expect(yearless.ok ? (yearless.plan.schedule ?? JOINED) : yearless.code).toEqual(JOINED);
    const dated = old.map((game, i) => ({ ...game, date: ["2025-11-10", "2025-12-28", "2026-01-05"][i] }));
    const sheet = file(0, ["roster", "stats", "schedule"], { players: [read("0", "Marcus", "Okafor")], schedule: dated });
    const planned = planTeamUpdate({ ...team, schedule: JOINED }, [okafor], cleanReadFiles([sheet]), "replace");
    expect(planned.ok ? planned.plan.schedule : planned.code).toBeNull();
  });

  it("a newer sheet corrects a saved score", () => {
    const fixed = [played[0], { ...played[1], score: "L 53-57" }];
    const planned = planTeamUpdate({ ...team, schedule: JOINED }, [okafor], cleanReadFiles([file(0, ["stats", "schedule"], { schedule: fixed })]), "replace");
    expect(planned.ok && planned.plan.schedule?.[1]).toEqual({ ...JOINED[1], team_score: 53 });
  });

  const update = (saved: ScheduleRow[], ...lists: [string[], object[]][]) => {
    const files = cleanReadFiles(lists.map(([kinds, schedule], i) => file(i, kinds, { schedule })));
    const planned = planTeamUpdate({ ...team, schedule: saved }, [okafor], files, "replace");
    return planned.ok ? (planned.plan.schedule ?? []) : [];
  };
  const brief = (rows: ScheduleRow[]) => rows.map((g) => `${g.game_date} ${g.opponent} ${g.team_score ?? ""}-${g.opponent_score ?? ""}`);

  it("two files from two seasons: only the newer season's games", () => {
    const old = [{ date: "2025-11-10", opponent: "Red Rock", score: "W 60-50", site: "home", league: false }];
    expect(brief(update([], [["schedule"], season], [["stats", "schedule"], old]))).toHaveLength(4);
    expect(brief(update([], [["schedule"], old], [["schedule"], season])).every((g) => !g.startsWith("2025"))).toBe(true);
  });

  it("two games in a day: each score on its own opponent, or on neither", () => {
    const day = (opponent: string, score: string | null) => ({ date: "2026-11-10", opponent, score, site: "home", league: false });
    const both = [day("Kent Valley", null), day("Saint Vincent", null)];
    expect(
      brief(
        update(
          [],
          [["schedule"], both],
          [
            ["stats", "schedule"],
            [day("St. V", "W 60-50"), day("Kent Valley", "L 40-70")],
          ],
        ),
      ).sort(),
    ).toEqual(["2026-11-10 Kent Valley 40-70", "2026-11-10 Saint Vincent 60-50"]);
    expect(
      brief(
        update(
          [],
          [["schedule"], [day("Kent Valley", null)]],
          [
            ["stats", "schedule"],
            [day("Lincoln", "W 60-50"), day("Kent Valley", "L 40-70")],
          ],
        ),
      ).sort(),
    ).toEqual(["2026-11-10 Kent Valley 40-70", "2026-11-10 Lincoln 60-50"]);
  });

  it("one printout with the stats and the games to come is the schedule: a game that was moved is there once", () => {
    const moved = [season[0], played[1], { ...season[2], date: "2027-01-07" }, season[3]];
    expect(brief(update(JOINED, [["roster", "stats", "schedule"], moved])).sort()).toEqual([
      "2026-11-07 Mesa Grande Academy 68-52",
      "2026-12-06 Pine Hollow 51-57",
      "2027-01-02 Mesa Grande Academy -",
      "2027-01-07 Red Rock -",
    ]);
  });

  it("last season's saved games don't stay under this season's", () => {
    const old = [{ ...JOINED[0], game_date: "2025-11-08" }];
    const planned = planTeamUpdate({ ...team, schedule: old }, [okafor], cleanReadFiles([file(0, ["stats", "schedule"], { schedule: played })]), "replace");
    expect(planned.ok && planned.plan.schedule?.map((game) => game.game_date)).toEqual(["2026-11-07", "2026-12-06"]);
  });

  it("a schedule replaces the team's, and leaves the players alone", () => {
    const files = cleanReadFiles([
      file(0, ["schedule"], {
        schedule: [
          { date: "2026-09-04", opponent: "Harbor Point", score: null, site: "home", league: true },
          { date: "9/11", opponent: "Mesa Grande", score: null, site: null, league: false },
          { date: "TBA", opponent: "Cedar Hill", score: null, site: "away", league: false },
        ],
      }),
    ]);
    const planned = planTeamUpdate({ ...team, season: "2026-27" }, [okafor], files, "replace");
    if (!planned.ok) throw new Error(planned.code);
    expect(planned.plan.players).toBeNull();
    expect(planned.plan.schedule).toEqual([
      { game_date: "2026-09-04", opponent: "Harbor Point", site: "H", team_score: null, opponent_score: null, is_league: true },
      { game_date: "2026-09-11", opponent: "Mesa Grande", site: "N", team_score: null, opponent_score: null, is_league: false },
    ]);
    expect(planned.plan.notes).toContain("One game wasn't saved to the schedule: the file didn't give a date.");
  });

  it("dates with no year use the team's season when the file's is written oddly", () => {
    const [read] = cleanReadFiles([file(0, ["schedule"], { schedule: [{ date: "3/5", opponent: "Mesa Grande", score: null, site: "home", league: false }] })]);
    const odd = { ...read, answer: { ...read.answer, team: { ...read.answer.team, season: "2027" } } };
    const planned = planTeamUpdate({ ...team, season: "2026-27" }, [okafor], [odd], "replace");
    if (!planned.ok) throw new Error(planned.code);
    expect(planned.plan.schedule?.map((game) => game.game_date)).toEqual(["2027-03-05"]);
  });
});

describe("files that don't fit", () => {
  it("another school's or sport's file isn't used", () => {
    const other = cleanReadFiles([file(0, ["roster"], { players: [read("5", "Renata", "Voss")] }, "Northgate")]);
    expect(planTeamUpdate(team, [okafor], other, "replace")).toEqual({ ok: false, code: "other_team" });
    const mixed = cleanReadFiles([
      file(0, ["roster"], { players: [read("5", "Renata", "Voss")] }, "Northgate"),
      file(1, ["roster"], { players: [read("0", "Marcus", "Okafor")] }),
    ]);
    const planned = planTeamUpdate(team, [okafor], mixed, "add");
    if (!planned.ok) throw new Error(planned.code);
    expect(planned.plan.players!.map((p) => p.last_name)).toEqual(["Okafor"]);
    expect(planned.plan.notes).toContain("Nothing about Northgate Lakers was used here: that's another team.");
  });

  it("stats for a team with no players yet ask for the roster first", () => {
    const stats = cleanReadFiles([
      file(0, ["stats"], { stats: [{ name: "Passing", columns: ["YDS"], rows: [{ number: "0", first: "Marcus", last: "Okafor", values: ["1,600"] }] }] }),
    ]);
    expect(planTeamUpdate(team, [], stats, "replace")).toEqual({ ok: false, code: "no_roster" });
  });

  it("a file with nothing for the team changes nothing", () => {
    expect(planTeamUpdate(team, [okafor], cleanReadFiles([file(0, [])]), "replace")).toEqual({ ok: false, code: "nothing_usable" });
  });
});

describe("the team's storylines and coach (Jed, Dec 3)", () => {
  const withNotes = (index: number, kinds: string[], notes: Record<string, unknown>, extra: Record<string, unknown> = {}) => {
    const f = file(index, kinds, extra);
    return { ...f, team: { ...f.team, ...notes } };
  };

  it("a roster-and-stats file with one storyline in it saves that storyline and the coach", () => {
    const files = cleanReadFiles([
      withNotes(0, ["roster"], { storylines: ["Won 9 straight at home"], coach: "Coach Renata Vasquez" }, { players: [read("0", "Marcus", "Okafor")] }),
    ]);
    const planned = planTeamUpdate(team, [okafor], files, "replace");
    if (!planned.ok) throw new Error(planned.code);
    expect(planned.plan.storylines).toEqual(["Won 9 straight at home"]);
    expect(planned.plan.coach).toBe("Renata Vasquez");
  });

  it("a file with only storylines is usable, and changes no players or schedule", () => {
    const files = cleanReadFiles([withNotes(0, [], { storylines: ["First playoff berth since 2019", "Okafor has thrown a TD in every game"] })]);
    const planned = planTeamUpdate(team, [okafor, harrow], files, "replace");
    if (!planned.ok) throw new Error(planned.code);
    expect(planned.plan).toMatchObject({
      players: null,
      schedule: null,
      storylines: ["First playoff berth since 2019", "Okafor has thrown a TD in every game"],
    });
  });

  it("a roster with no storylines leaves the team's own (null), and storylines from several files come in order without repeats, up to 8", () => {
    const rosterOnly = planTeamUpdate(team, [okafor], cleanReadFiles([file(0, ["roster"], { players: [read("0", "Marcus", "Okafor")] })]), "replace");
    if (!rosterOnly.ok) throw new Error(rosterOnly.code);
    expect([rosterOnly.plan.storylines, rosterOnly.plan.coach]).toEqual([null, null]);

    const many = Array.from({ length: 6 }, (_, i) => `Storyline ${i + 1}`);
    const files = cleanReadFiles([withNotes(0, [], { storylines: many }), withNotes(1, [], { storylines: ["Storyline 1", "Extra A", "Extra B", "Extra C"] })]);
    const planned = planTeamUpdate(team, [okafor], files, "replace");
    if (!planned.ok) throw new Error(planned.code);
    expect(planned.plan.storylines).toEqual([...many, "Extra A", "Extra B"]);
  });

  it("another team's storylines aren't used", () => {
    const files = cleanReadFiles([
      withNotes(0, [], { storylines: ["Not ours"] }, {}),
      { ...withNotes(1, [], { storylines: ["Theirs"] }), team: { ...file(1, [], {}, "Cedar Falls").team, storylines: ["Theirs"] } },
    ]);
    const planned = planTeamUpdate(team, [okafor], files, "replace");
    if (!planned.ok) throw new Error(planned.code);
    expect(planned.plan.storylines).toEqual(["Not ours"]);
  });
});

describe("what a new roster would change, said before it's saved", () => {
  const harrow = saved("12", "Jonas", "Harrow", { height: `6'1"`, grade: "Jr." });
  const added = saved("99", "Ann", "Bell");
  const plan = (players: ReturnType<typeof read>[], over: Partial<Parameters<typeof planTeamUpdate>[0]> = {}, info: Record<string, unknown> = {}) => {
    const one = file(0, ["roster"], { players });
    const files = cleanReadFiles([{ ...one, team: { ...one.team, ...info } }]);
    const planned = planTeamUpdate({ ...team, ...over }, [okafor, harrow, added], files, "replace");
    if (!planned.ok) throw new Error(planned.code);
    return planned.plan;
  };

  it("names who comes off and what changes", () => {
    const { changes } = plan([
      read("0", "Marcus", "Okafor", { position: "QB", grade: "Sr." }),
      read("14", "Jonas", "Harrow", { position: "QB", grade: "Sr.", height: `6'1"` }),
    ]);
    expect(changes.removed).toEqual(["#99 Ann Bell"]);
    expect(changes.changed).toEqual(["Jonas Harrow: number 12 to 14, class Jr. to Sr."]);
    expect(changes.season).toBeNull();
  });

  it("the same thing written another way isn't a change, so a hand edit it would take back stands out", () => {
    const { changes } = plan([
      read("0", "Marcus", "Okafor", { position: "QB", grade: "Sr", height: "6-2" }),
      read("12", "Jonas", "Harrow", { position: "QB", grade: "jr", height: "6-01" }),
      read("99", "Ann", "Bell"),
    ]);
    expect(changes.changed.filter((line) => line.startsWith("Jonas"))).toEqual([]);
    expect(plan([read("12", "Jonas", "Harrow", { position: "QB", grade: "Jr", height: "6-11" })]).changes.changed).toEqual([
      `Jonas Harrow: height 6'1" to 6-11`,
    ]);
  });

  it("an initial never takes the place of the first name that's there, even with a new number", () => {
    const { players, changes } = plan([read("0", "M.", "Okafor"), read("14", "J.", "Harrow"), read("99", "Ann", "Bell")]);
    expect(players!.map((player) => [player.jersey, player.first_name])).toEqual([
      ["0", "Marcus"],
      ["14", "Jonas"],
      ["99", "Ann"],
    ]);
    expect(changes.removed).toEqual([]);
  });

  it("two players one initial could be aren't guessed between", () => {
    const twins = [saved("3", "Jonas", "Harrow"), saved("4", "Jude", "Harrow")];
    const planned = planTeamUpdate(team, twins, cleanReadFiles([file(0, ["roster"], { players: [read("20", "J.", "Harrow")] })]), "replace");
    expect(planned.ok && planned.plan.changes.removed).toEqual(["#3 Jonas Harrow", "#4 Jude Harrow"]);
  });

  it("an initial higher on the page never takes the place of the player who's named in full below it", () => {
    const jonas = saved("12", "Jonas", "Harrow", { pronunciations: ["HAIR-oh"], position: null, grade: null });
    for (const mode of ["replace", "add"] as const) {
      const roster = [read("3", "J.", "Harrow"), read("12", "Jonas", "Harrow")];
      const planned = planTeamUpdate(team, [jonas], cleanReadFiles([file(0, ["roster"], { players: roster })]), mode);
      const said = planned.ok ? planned.plan.players!.map((player) => [player.jersey, player.pronunciations[0] ?? null]) : [];
      expect(said.sort()).toEqual([
        ["12", "HAIR-oh"],
        ["3", null],
      ]);
      expect(planned.ok && planned.plan.changes.changed.filter((line) => line.includes("number"))).toEqual([]);
    }
  });

  it("two of one initial and last name, and one saved player they could be: neither is guessed to be them", () => {
    const planned = planTeamUpdate(
      team,
      [saved("12", "Jonas", "Harrow")],
      cleanReadFiles([file(0, ["roster"], { players: [read("3", "J.", "Harrow"), read("4", "J.", "Harrow")] })]),
      "replace",
    );
    expect(planned.ok && planned.plan.changes.removed).toEqual(["#12 Jonas Harrow"]);
  });

  it("says when the file is from another season", () => {
    expect(plan([read("0", "Marcus", "Okafor")], { season: "2026-27" }, { season: "2025-26" }).changes.season).toBe("2025-26");
    expect(plan([read("0", "Marcus", "Okafor")], { season: "2026-27" }, { season: "2026-27" }).changes.season).toBeNull();
  });

  it("names the players removed, once it's done", () => {
    const { notes } = plan([read("0", "Marcus", "Okafor")]);
    expect(notes).toContain("Not in the new roster, so taken off: #12 Jonas Harrow, #99 Ann Bell.");
  });
});
