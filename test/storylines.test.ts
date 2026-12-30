import { describe, expect, it } from "vitest";
import type { ScheduleSource } from "@/lib/live/board";
import {
  cellsOf,
  computeStorylines,
  milestoneFor,
  namesTeam,
  teamStorylines,
  type StoryInput,
  type StoryPlayer,
  type StoryTeam,
} from "@/lib/storylines/compute";
import { splitStoryline } from "@/lib/storylines/split";
import { MAX_HEADLINE_WORDS, wordsIn } from "@/lib/storylines/types";

// The storyline engine (Phase 5, Jed, Dec 4) on made-up teams: Kettle Creek
// Comets at Ashford Glen Falcons. Every name and number is invented.

const player = (side: string, jersey: string, first: string, last: string, extra: Partial<StoryPlayer> = {}): StoryPlayer => ({
  id: `${side}-${jersey}`,
  who: `${last.toLowerCase()}|${jersey}`,
  jersey,
  first,
  last,
  season: [],
  career: [],
  games: [],
  ...extra,
});

const game = (date: string, opponent: string, site: "H" | "A" | "N", us: number | null, them: number | null): ScheduleSource => ({
  game_date: date,
  opponent,
  site,
  team_score: us,
  opponent_score: them,
  is_league: false,
});

const team = (side: "home" | "away", school: string, mascot: string | null, extra: Partial<StoryTeam> = {}): StoryTeam => ({
  side,
  school,
  mascot,
  players: [],
  schedule: [],
  storylines: [],
  statsAt: "2026-12-01T18:00:00Z",
  scheduleAt: "2026-11-28T18:00:00Z",
  storylinesAt: "2026-11-28T18:00:00Z",
  ...extra,
});

const input = (home: Partial<StoryTeam>, away: Partial<StoryTeam>, date = "2026-12-11"): StoryInput => ({
  sport: "basketball",
  home: team("home", "Ashford Glen", "Falcons", home),
  away: team("away", "Kettle Creek", "Comets", away),
  date,
});

const byKind = (input: StoryInput, kind: string) => computeStorylines(input).filter((row) => row.kind === kind);

describe("leaders", () => {
  it("the team leader in an averaged stat, with the next best", () => {
    const rows = byKind(
      input(
        {},
        {
          players: [
            player("comets", "3", "Tyson", "Hargrove", { season: ["PPG 22.0, RPG 4.0, APG 2.0"] }),
            player("comets", "13", "Siosaia", "Tuipulotu", { season: ["PPG 12.5, RPG 9.0, APG 1.0"] }),
          ],
        },
      ),
      "leader",
    );
    expect(rows[0]).toMatchObject({
      key: "leader:away:hargrove|3:points",
      side: "away",
      playerId: "comets-3",
      who: "hargrove|3",
      about: "Tyson Hargrove, Comets",
      headline: "Hargrove leads the Comets at 22.0 points",
      support: "22.0 a game. Next best: Tuipulotu, 12.5",
      source: "Comets stats, uploaded Dec 1",
    });
    expect(rows.map((row) => row.headline)).toContain("Tuipulotu leads the Comets at 9.0 rebounds");
  });

  it("reads a college sheet's AVG by the column before it: minutes are never points", () => {
    const line = (pts: number, avg: string, tot: number, reb: string, min: string) =>
      `GP-GS 9-9, MIN 310, AVG ${min}, FG-FGA 40-90, FG% .444, TOT ${tot}, AVG ${reb}, AST 20, TO 11, PTS ${pts}, AVG ${avg}`;
    const rows = byKind(
      input(
        {},
        {
          players: [
            player("comets", "3", "Tyson", "Hargrove", { season: [line(139, "15.4", 41, "4.6", "25.8")] }),
            player("comets", "13", "Siosaia", "Tuipulotu", { season: [line(96, "10.7", 58, "6.4", "34.4")] }),
          ],
        },
      ),
      "leader",
    );
    const points = rows.find((row) => row.key.endsWith(":points"));
    expect(points).toMatchObject({
      playerId: "comets-3",
      headline: "Hargrove leads the Comets at 15.4 points",
      support: "15.4 a game. Next best: Tuipulotu, 10.7",
    });
    expect(rows.find((row) => row.key.endsWith(":rebounds"))).toMatchObject({ playerId: "comets-13", support: "6.4 a game. Next best: Hargrove, 4.6" });
    expect(JSON.stringify(rows)).not.toMatch(/25\.8|34\.4/);
  });

  it("a whole-number average printed under PTS is still an average", () => {
    const rows = byKind(
      input(
        {
          players: [
            player("falcons", "0", "Jaylen", "Pruitt", { season: ["Scoring: GP 10, PTS 20.0"] }),
            player("falcons", "11", "Isaiah", "Carter", { season: ["Scoring: GP 10, PTS 12.4"] }),
          ],
        },
        {},
      ),
      "leader",
    );
    expect(rows.map((row) => row.headline)).toContain("Pruitt leads the Falcons at 20.0 points");
  });

  it("works out the average from a total and games played", () => {
    const rows = byKind(
      input(
        {
          players: [
            player("falcons", "0", "Jaylen", "Pruitt", { season: ["Scoring: GP 10, PTS 190"] }),
            player("falcons", "11", "Isaiah", "Carter", { season: ["Scoring: GP 10, PTS 83"] }),
          ],
        },
        {},
      ),
      "leader",
    );
    expect(rows[0].headline).toBe("Pruitt leads the Falcons at 19.0 points");
  });

  it("a tie isn't a lead, and nobody to lead isn't one", () => {
    expect(
      byKind(
        input({}, { players: [player("c", "1", "A", "Ames", { season: ["PPG 10.0"] }), player("c", "2", "B", "Bell", { season: ["PPG 10.0"] })] }),
        "leader",
      ),
    ).toEqual([]);
    expect(byKind(input({}, { players: [player("c", "1", "A", "Ames", { season: ["PPG 10.0"] })] }), "leader")).toEqual([]);
  });

  it("football's yards are read from their own table", () => {
    const rows = computeStorylines({
      ...input(
        {
          players: [
            player("f", "4", "Marcus", "Odom", { season: ["Rushing: ATT 120, YDS 855, TD 9", "Receiving: REC 4, YDS 30"] }),
            player("f", "8", "Leo", "Vance", { season: ["Rushing: ATT 30, YDS 140", "Receiving: REC 30, YDS 512"] }),
          ],
        },
        {},
      ),
      sport: "football",
    });
    expect(rows.map((row) => row.headline)).toEqual(
      expect.arrayContaining(["Odom leads the Falcons with 855 rushing yards", "Vance leads the Falcons with 512 receiving yards"]),
    );
  });
});

describe("milestones", () => {
  it("a round career number within 1.5 games of the season's pace", () => {
    const rows = byKind(
      input({ players: [player("falcons", "0", "Jaylen", "Pruitt", { season: ["PPG 19.0"], career: ["Career: GP 60, PTS 988"] })] }, {}),
      "milestone",
    );
    expect(rows).toEqual([
      expect.objectContaining({
        key: "milestone:home:pruitt|0:points:1000",
        headline: "Pruitt is 12 points from 1,000",
        support: "988 career points, averaging 19.0 this season",
        source: "Falcons career stats, uploaded Dec 1",
      }),
    ]);
  });

  it("too far, or no career totals uploaded: none", () => {
    expect(byKind(input({ players: [player("f", "0", "J", "Pruitt", { season: ["PPG 5.0"], career: ["PTS 950"] })] }, {}), "milestone")).toEqual([]);
    expect(byKind(input({ players: [player("f", "0", "J", "Pruitt", { season: ["PPG 19.0, PTS 990"] })] }, {}), "milestone")).toEqual([]);
  });

  it("milestoneFor takes the next mark only", () => {
    expect(milestoneFor(988, [500, 1000, 1500], 30)).toEqual({ mark: 1000, gap: 12 });
    expect(milestoneFor(1000, [500, 1000, 1500], 30)).toBeNull();
  });
});

describe("season highs", () => {
  it("the team's best scoring night, after four games", () => {
    const schedule = [
      game("2026-11-20", "Briar Point", "H", 70, 60),
      game("2026-11-24", "Stonegate", "A", 82, 59),
      game("2026-11-28", "Seaview", "H", 75, 70),
      game("2026-12-01", "Linden", "A", 72, 74),
    ];
    const [high] = byKind(input({}, { schedule }), "high");
    expect(high).toMatchObject({
      key: "high:away:2026-11-24",
      headline: "Comets' season high: 82 at Stonegate",
      support: "Nov 24 at Stonegate, 82-59. They average 74.8",
    });
  });

  it("a player's best single game, from game-by-game lines", () => {
    const games = (points: number[]) => points.map((n, i) => ({ date: `2026-11-2${i}`, opponent: `Opponent ${i}`, line: `PTS ${n}, REB ${i + 5}` }));
    const rows = byKind(
      input(
        {},
        {
          players: [
            player("c", "13", "Siosaia", "Tuipulotu", { games: [...games([10, 12]), { date: "2026-12-01", opponent: "Seaview", line: "PTS 24, REB 14" }] }),
            player("c", "3", "Tyson", "Hargrove", { games: games([20, 22, 21]) }),
          ],
        },
      ),
      "high",
    );
    expect(rows[0]).toMatchObject({
      key: "high:away:tuipulotu|13:points",
      playerId: "c-13",
      headline: "Tuipulotu's season high: 24 points vs. Seaview",
      support: "Dec 1, with REB 14",
      source: "Comets game stats, uploaded Dec 1",
    });
  });

  it("football's game highs come from their own table: a passing day is no rushing high", () => {
    const log = (table: string, yards: number[]) => yards.map((n, i) => ({ date: `2026-10-0${i + 1}`, opponent: `Opponent ${i}`, line: `${table}: YDS ${n}` }));
    const rows = computeStorylines({
      ...input(
        {
          players: [
            player("f", "12", "Drew", "Hollins", { games: log("Passing", [250, 310, 198]) }),
            player("f", "4", "Marcus", "Odom", { games: log("Rushing", [112, 141, 90]) }),
            // No table name: which YDS it is can't be told, so it tells nothing.
            player("f", "8", "Leo", "Vance", { games: [{ date: "2026-10-01", opponent: "Opponent 0", line: "YDS 400" }, ...log("Receiving", [80, 60])] }),
          ],
        },
        {},
      ),
      sport: "football",
    }).filter((row) => row.kind === "high");
    // Too long with the opponent too: the stat stays in the headline and the opponent moves to the support line.
    expect(rows.map((row) => [row.headline, row.support])).toEqual([
      ["Odom's season high: 141 rushing yards", "Oct 2 vs. Opponent 1"],
      ["Hollins' season high: 310 passing yards", "Oct 2 vs. Opponent 1"],
    ]);
  });

  it("a team name not ending in s takes 's", () => {
    const schedule = [
      game("2026-11-20", "Briar Point", "H", 70, 60),
      game("2026-11-24", "Stonegate", "A", 82, 59),
      game("2026-11-28", "Seaview", "H", 75, 70),
      game("2026-12-01", "Linden", "A", 72, 74),
    ];
    const [high] = computeStorylines({ ...input({}, {}), away: team("away", "Kettle Creek", "Storm", { schedule }) }).filter((row) => row.kind === "high");
    expect(high.headline).toBe("Storm's season high: 82 at Stonegate");
  });
});

describe("streaks and form", () => {
  it("three or more in a row, keyed by its first game", () => {
    const schedule = [
      game("2026-11-10", "Briar Point", "H", 64, 66),
      game("2026-11-14", "Stonegate", "H", 83, 55),
      game("2026-11-18", "Seaview", "A", 70, 60),
      game("2026-11-22", "Linden", "H", 71, 60),
      game("2026-12-20", "Later Game", "H", null, null),
    ];
    const [row] = byKind(input({ schedule }, {}), "streak");
    expect(row).toMatchObject({
      key: "streak:home:W:2026-11-14",
      headline: "Falcons have won three straight",
      support: "Last loss: Nov 10 vs. Briar Point, 64-66",
      source: "Falcons schedule, uploaded Nov 28",
    });
    expect(byKind(input({ schedule: schedule.slice(0, 3) }, {}), "streak")).toEqual([]);
  });

  it("a school with no mascot is singular", () => {
    const schedule = [game("2026-11-14", "A", "H", 50, 40), game("2026-11-18", "B", "H", 50, 40), game("2026-11-22", "C", "H", 50, 40)];
    const rows = computeStorylines({ ...input({}, {}), home: team("home", "Ashford Glen", null, { schedule }) });
    expect(rows.find((row) => row.kind === "streak")?.headline).toBe("Ashford Glen has won three straight");
  });

  it("form: the last three against the season average", () => {
    const schedule = [60, 62, 58, 61, 80, 82, 84].map((n, i) => game(`2026-11-${10 + i}`, `Team ${i}`, "H", n, 50));
    const [row] = byKind(input({ schedule }, {}), "form");
    expect(row).toMatchObject({
      key: "form:home:up",
      headline: "Falcons averaging 82.0 over the last three",
      support: "Last three: 80, 82, 84. Season average: 69.6",
    });
    const steady = [60, 62, 58, 61, 60, 61, 62].map((n, i) => game(`2026-11-${10 + i}`, `Team ${i}`, "H", n, 50));
    expect(byKind(input({ schedule: steady }, {}), "form")).toEqual([]);
  });
});

describe("the two teams together", () => {
  it("names a team as printed: with or without its mascot or HS", () => {
    const comets = { school: "Kettle Creek", mascot: "Comets" };
    expect(namesTeam("Kettle Creek", comets)).toBe(true);
    expect(namesTeam("Kettle Creek Comets", comets)).toBe(true);
    expect(namesTeam("Kettle Creek HS", comets)).toBe(true);
    expect(namesTeam("Kettle", comets)).toBe(false);
    expect(namesTeam("Kettle Creek Christian", comets)).toBe(false);
  });

  it("a later meeting: first of two, told from each side", () => {
    const [row] = byKind(input({ schedule: [game("2027-01-22", "Kettle Creek", "A", null, null)] }, {}), "meeting");
    expect(row).toMatchObject({
      key: "meeting:2027-01-22",
      side: "both",
      sides: {
        home: { headline: "First of two with the Comets", support: "Again Jan 22 at Kettle Creek" },
        away: { headline: "First of two with the Falcons", support: "Again Jan 22 at Kettle Creek" },
      },
      source: "Falcons schedule, uploaded Nov 28",
    });
  });

  it("an earlier meeting from the away schedule only, turned round for the home side", () => {
    const [row] = byKind(input({}, { schedule: [game("2026-11-20", "Ashford Glen Falcons", "H", 70, 62)] }), "meeting");
    expect(row.sides).toEqual({
      home: { headline: "Falcons lost the first meeting 70-62", support: "Nov 20: 62-70" },
      away: { headline: "Comets won the first meeting 70-62", support: "Nov 20: 70-62" },
    });
    expect(row.source).toBe("Comets schedule, uploaded Nov 28");
  });

  it("shared opponents, the ones they did differently against first", () => {
    const rows = byKind(
      input(
        { schedule: [game("2026-11-14", "Stonegate", "H", 83, 55), game("2026-11-16", "Linden", "H", 60, 50)] },
        { schedule: [game("2026-11-15", "Stonegate HS", "A", 60, 64), game("2026-11-17", "Linden", "A", 70, 60), game("2026-11-19", "Seaview", "A", 82, 59)] },
      ),
      "shared",
    );
    expect(rows.map((row) => row.key)).toEqual(["shared:stonegate", "shared:linden"]);
    expect(rows[0].sides?.home.headline).toBe("Falcons beat Stonegate; Comets lost to them");
    expect(rows[0].sides?.away.headline).toBe("Comets lost to Stonegate; Falcons beat them");
    expect(rows[1].sides?.home.headline).toBe("Falcons beat Linden by 10; Comets by 10");
  });
});

describe("the team's own storylines", () => {
  it("split at a natural break, about the one player it names", () => {
    const rows = byKind(
      input(
        {
          players: [player("falcons", "33", "Xavier", "Blankenship")],
          storylines: ["Blankenship has blocked a shot in every game, and twice had five", "Won 9 straight at home"],
        },
        {},
      ),
      "uploaded",
    );
    expect(rows[0]).toMatchObject({
      playerId: "falcons-33",
      headline: "Blankenship has blocked a shot in every game",
      support: "and twice had five",
      source: "Falcons storylines, Nov 28",
    });
    expect(rows[1]).toMatchObject({ playerId: null, about: "Falcons", headline: "Won 9 straight at home", support: "" });
    // The same words give the same key after a re-upload.
    expect(byKind(input({ storylines: ["Won 9 straight at home"] }, {}), "uploaded")[0].key).toBe(rows[1].key);
  });

  it("splitStoryline keeps every word, in order", () => {
    const text = "Okafor has thrown a touchdown pass in every game this season, a school record";
    const { headline, support } = splitStoryline(text);
    expect(wordsIn(headline)).toBeLessThanOrEqual(MAX_HEADLINE_WORDS);
    expect(`${headline} ${support}`.replace(/[,]/g, "")).toBe(text.replace(/[,]/g, ""));
    expect(splitStoryline("One two three four five six seven eight nine ten")).toEqual({
      headline: "One two three four five six seven eight",
      support: "nine ten",
    });
    // "vs." doesn't end a sentence.
    expect(splitStoryline("Hargrove hit the game-winner vs. Tolland Ridge with 2 seconds left")).toEqual({
      headline: "Hargrove hit the game-winner vs. Tolland Ridge",
      support: "with 2 seconds left",
    });
    expect(splitStoryline("Senior night — the last home game for eleven seniors")).toEqual({
      headline: "Senior night",
      support: "the last home game for eleven seniors",
    });
  });
});

describe("the whole list", () => {
  it("every headline is 8 words or fewer, every key once, in the kinds' order", () => {
    const schedule = [62, 60, 58, 81, 84, 86].map((n, i) => game(`2026-11-${10 + i}`, `Team ${i}`, "H", n, 50));
    const rows = computeStorylines(
      input(
        {
          players: [
            player("f", "0", "Jaylen", "Pruitt", { season: ["PPG 19.0, RPG 4.0, APG 4.8"], career: ["PTS 988"] }),
            player("f", "11", "Isaiah", "Carter", { season: ["PPG 8.3, RPG 4.8, APG 2.0"] }),
          ],
          schedule,
          storylines: ["A very long storyline that has many more than eight words in it"],
        },
        { schedule: [game("2026-11-12", "Team 1", "A", 50, 60)] },
      ),
    );
    expect(rows.length).toBeGreaterThan(5);
    for (const row of rows) expect(wordsIn(row.headline)).toBeLessThanOrEqual(MAX_HEADLINE_WORDS);
    expect(new Set(rows.map((row) => row.key)).size).toBe(rows.length);
    expect(rows.map((row) => row.kind)).toEqual([...rows.map((row) => row.kind)].sort((a, b) => order(a) - order(b)));
  });

  it("reads a cell either way round, with games played", () => {
    expect(cellsOf("Rushing: GP 13, CAR 151, YDS 1,106, TD 12")).toContainEqual({ label: "YDS", value: "1,106" });
    expect(cellsOf("Scoring: GP 10, PTS 190, 19.0 PPG")).toEqual([
      { label: "GP", value: "10" },
      { label: "PTS", value: "190" },
      { label: "PPG", value: "19.0" },
    ]);
  });
});

const KINDS = ["milestone", "streak", "uploaded", "leader", "meeting", "shared", "form", "high"];
const order = (kind: string) => KINDS.indexOf(kind);

describe("the practice game (lib/practice/basketball.json)", () => {
  it("gives these storylines on its day, Dec 11", async () => {
    const { default: data } = await import("@/lib/practice/basketball.json");
    const team = (side: "home" | "away", key: string): StoryTeam => {
      const t = data.teams.find((x) => x.key === key)!;
      return {
        side,
        school: t.roster.school,
        mascot: t.roster.mascot,
        players: t.players.map((p) =>
          player(key, p.jersey, p.first_name, p.last_name, {
            season: p.season_lines,
            career: (p as { career_lines?: string[] }).career_lines ?? [],
            games: (p as { game_lines?: StoryPlayer["games"] }).game_lines ?? [],
          }),
        ),
        schedule: t.schedule.map((g) => ({ ...g, site: g.site as "H" | "A" | "N" })),
        storylines: (t as { storylines?: string[] }).storylines ?? [],
        statsAt: null,
        scheduleAt: null,
        storylinesAt: null,
      };
    };
    const rows = computeStorylines({ sport: "basketball", home: team("home", "falcons"), away: team("away", "comets"), date: data.matchup.game_date });
    expect(rows.map((row) => `${row.side}: ${row.side === "both" ? `${row.sides?.home.headline} / ${row.sides?.away.headline}` : row.headline}`))
      .toMatchInlineSnapshot(`
      [
        "home: Pruitt is 12 points from 1,000",
        "home: Won 9 straight at home",
        "away: Hargrove hit the game-winner vs. Tolland Ridge",
        "home: Pruitt leads the Falcons at 19.0 points",
        "home: Blankenship leads the Falcons at 2.3 blocks",
        "away: Hargrove leads the Comets at 22.0 points",
        "away: Tuipulotu leads the Comets at 9.5 rebounds",
        "away: Nguyen leads the Comets at 5.5 assists",
        "both: First of two with the Comets / First of two with the Falcons",
        "home: Falcons' season high: 83 vs. Stonegate",
        "away: Tuipulotu's season high: 24 points vs. Seaview",
        "away: Tuipulotu's season high: 14 rebounds vs. Seaview",
        "away: Comets' season high: 82 at Seaview",
      ]
    `);
  });
});

describe("a team's own page, with no game scheduled (Jed, Dec 30)", () => {
  const starters = [
    player("home", "3", "Jaylen", "Pruitt", { season: ["GP 10, PTS 190, PPG 19.0"], career: ["GP 60, PTS 988"] }),
    player("home", "12", "Cole", "Vance", { season: ["GP 10, PTS 110, PPG 11.0"] }),
  ];
  const won = ["2026-11-20", "2026-11-24", "2026-11-28", "2026-12-04", "2026-12-08"].map((date, i) => game(date, `Opponent ${i + 1}`, "H", 60 + i, 50));

  it("has milestones, streaks, leaders and highs from the stats and schedule alone", () => {
    const rows = teamStorylines(team("home", "Ashford Glen", "Falcons", { players: starters, schedule: won }), "basketball");
    expect(rows.map((row) => row.headline)).toEqual([
      "Pruitt is 12 points from 1,000",
      "Falcons have won five straight",
      "Pruitt leads the Falcons at 19.0 points",
      "Falcons' season high: 64 vs. Opponent 5",
    ]);
  });

  it("is what Create Game offers for the team, less the lines typed on the page itself", () => {
    const falcons = { players: starters, schedule: won, storylines: ["Won 9 straight at home"] };
    const offered = computeStorylines(input(falcons, {})).filter((row) => row.side === "home" && row.kind !== "uploaded");
    expect(teamStorylines(team("home", "Ashford Glen", "Falcons", falcons), "basketball").map((row) => row.key)).toEqual(offered.map((row) => row.key));
  });

  it("counts every game with a score, and says nothing for a team with neither", () => {
    const later = [...won, game("2027-02-01", "Granite", "A", 90, 40), game("2027-02-05", "Mesa", "A", null, null)];
    expect(teamStorylines(team("home", "Ashford Glen", "Falcons", { schedule: later }), "basketball")[0].headline).toBe("Falcons have won six straight");
    expect(teamStorylines(team("home", "Ashford Glen", "Falcons"), "basketball")).toEqual([]);
  });
});
