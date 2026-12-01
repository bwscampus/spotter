import { describe, expect, it } from "vitest";
import { BLANK_PLAYER, EMPTY_TEAM, savedRow, type EditorRow } from "@/lib/rosters/editor";
import type { RosterPlayer } from "@/lib/rosters/types";
import type { StatsExtractResponse } from "@/lib/stats/types";
import { answer, checksFor, checksHeading, rowsToLook, saveLabel, wrongTeams } from "@/lib/upload/checks";
import { addFiles, formatOf, guessKind, readingOrder, readLabel, sizeLabel, tooBig, typeTag, unsupported, type QueuedFile } from "@/lib/upload/files";
import { MAX_FILE_BYTES, MAX_FILES } from "@/lib/upload/limits";
import { buildTable, savedCounts, type StatsRead, type UploadInputs } from "@/lib/upload/review";
import { readSentTeam } from "@/lib/upload/sentTeam";
import { checkSheet, levelIn, namesSchool } from "@/lib/upload/sheetTeam";

// =============================================================================
// The new upload's rules (build phase 7b): what each file is, what is too big,
// the team a stats sheet is for, and the checks beside the review table.
// =============================================================================

const file = (name: string, size = 1000, type = "") => new File([new Uint8Array(Math.min(size, 10))], name, { type }) as File & { size: number };
const sized = (name: string, size: number) => Object.defineProperty(file(name), "size", { value: size }) as File;

describe("the files", () => {
  it("guesses what each file holds from its name, roster when it can't tell", () => {
    expect(guessKind("HP_stats.xlsx")).toBe("stats");
    expect(guessKind("Season Leaders.pdf")).toBe("stats");
    expect(guessKind("HP_schedule.jpg")).toBe("schedule");
    expect(guessKind("2026 Results.csv")).toBe("schedule");
    expect(guessKind("HP_roster_2026.pdf")).toBe("roster");
    expect(guessKind("IMG_4410.HEIC")).toBe("roster");
  });

  it("knows how each file is read, and which it can't", () => {
    expect(formatOf(file("a.pdf"))).toBe("pdf");
    expect(formatOf(file("a.HEIC"))).toBe("image");
    expect(formatOf(file("a.xlsx"))).toBe("xlsx");
    expect(formatOf(file("a.csv"))).toBe("csv");
    expect(formatOf(file("a.txt"))).toBe("text");
    expect(formatOf(file("a.docx"))).toBeNull();
    expect(formatOf(file("a.xls"))).toBeNull();
  });

  it("labels the list the way the design does", () => {
    expect(typeTag("HP_roster_2026.pdf")).toBe("PDF");
    expect(typeTag("photo.jpeg")).toBe("JPG");
    expect(sizeLabel(412 * 1024)).toBe("412 KB");
    expect(sizeLabel(2.1 * 1024 * 1024)).toBe("2.1 MB");
    expect(sizeLabel(46 * 1024 * 1024)).toBe("46 MB");
    expect(readLabel(0)).toBe("Read files");
    expect(readLabel(1)).toBe("Read 1 file");
    expect(readLabel(3)).toBe("Read 3 files");
  });

  it("holds each file to 20 MB, and says which one and how big", () => {
    expect(MAX_FILE_BYTES).toBe(20 * 1024 * 1024);
    const big: QueuedFile = { id: "f1", kind: "roster", source: { type: "file", file: sized("HP_film_notes.pdf", 46 * 1024 * 1024) } };
    expect(tooBig(big)).toMatchObject({ head: "HP_film_notes.pdf is 46 MB.", action: "remove" });
    expect(tooBig({ ...big, source: { type: "file", file: sized("ok.pdf", MAX_FILE_BYTES) } })).toBeNull();
    expect(unsupported({ id: "f2", kind: "stats", source: { type: "file", file: file("old.xls") } })?.body).toContain("Save it as .xlsx");
  });

  it("takes 10 files at most, and reads rosters first, then stats, then schedules", () => {
    let id = 0;
    const many = Array.from({ length: 12 }, (_, index) => file(`roster-${index}.pdf`));
    const { queue, leftOut } = addFiles([], many, () => `f${(id += 1)}`);
    expect(MAX_FILES).toBe(10);
    expect(queue).toHaveLength(10);
    expect(leftOut).toBe(2);
    const mixed = addFiles([], [file("sched.pdf"), file("stats.xlsx"), file("roster.pdf")], () => `g${(id += 1)}`).queue;
    expect(readingOrder(mixed).map((item) => item.kind)).toEqual(["roster", "stats", "schedule"]);
  });
});

describe("the team sent with a stats sheet or schedule", () => {
  const team = { school: "Harbor Prep", mascot: null, sport: "football", season: "2026", players: [{ key: "row-1", jersey: "00", first_name: "Devin", last_name: "Cross" }] };

  it("is read field by field, keeping 00 as text", () => {
    expect(readSentTeam(JSON.stringify(team))).toEqual(team);
  });

  it("is refused when anything is off", () => {
    expect(readSentTeam("not json")).toBeNull();
    expect(readSentTeam(JSON.stringify({ ...team, sport: "curling" }))).toBeNull();
    expect(readSentTeam(JSON.stringify({ ...team, school: "" }))).toBeNull();
    expect(readSentTeam(JSON.stringify({ ...team, players: [{ key: "k", jersey: 7, first_name: null, last_name: "X" }] }))).toBeNull();
    expect(readSentTeam(JSON.stringify({ ...team, players: Array.from({ length: 301 }, (_, i) => ({ key: `k${i}`, jersey: null, first_name: null, last_name: "X" })) }))).toBeNull();
  });
});

describe("whose stats sheet it is", () => {
  it("reads the level a sheet's name says", () => {
    expect(levelIn("Harbor Prep JV Football")).toBe("jv");
    expect(levelIn("Harbor Prep Junior Varsity")).toBe("jv");
    expect(levelIn("Harbor Prep Frosh")).toBe("freshman");
    expect(levelIn("Harbor Prep Varsity")).toBe("varsity");
    expect(levelIn("Harbor Prep")).toBeNull();
  });

  it("matches a school by its own words, not by 'High School' or the sport", () => {
    expect(namesSchool("Harbor Prep Football", "Harbor Prep")).toBe(true);
    expect(namesSchool("HARBOR PREP HS", "Harbor Prep")).toBe(true);
    expect(namesSchool("Mesa Verde Football", "Harbor Prep")).toBe(false);
  });

  it("calls a sheet another team's only when its names don't match either", () => {
    expect(checkSheet({ sheetTeam: "Mesa Verde Football", school: "Harbor Prep", level: "", matched: 2, total: 33 })).toEqual({ kind: "other", sheetTeam: "Mesa Verde Football", unmatched: 31, total: 33 });
    // Most names on the roster: an odd header, not another team.
    expect(checkSheet({ sheetTeam: "HP Knights", school: "Harbor Prep", level: "", matched: 30, total: 33 }).kind).toBe("ok");
    expect(checkSheet({ sheetTeam: null, school: "Harbor Prep", level: "", matched: 0, total: 12 }).kind).toBe("other");
    expect(checkSheet({ sheetTeam: null, school: "Harbor Prep", level: "", matched: 0, total: 3 }).kind).toBe("ok");
  });

  it("flags a JV sheet on a varsity roster, but not on a JV one", () => {
    expect(checkSheet({ sheetTeam: "Harbor Prep JV", school: "Harbor Prep", level: "", matched: 20, total: 22 })).toEqual({ kind: "level", sheetTeam: "Harbor Prep JV", sheetLevel: "jv" });
    expect(checkSheet({ sheetTeam: "Harbor Prep JV", school: "Harbor Prep", level: "jv", matched: 20, total: 22 }).kind).toBe("ok");
  });
});

// The review: a small made-up roster, and a stats sheet against it.
const player = (jersey: string, first: string, last: string, extra: Partial<RosterPlayer> = {}): RosterPlayer => ({ ...BLANK_PLAYER, jersey, first_name: first, last_name: last, ...extra });
const rowsOf = (...players: RosterPlayer[]): EditorRow[] => players.map((each) => savedRow(each, null));
const statsRead = (fileId: string, blocks: Array<{ jersey: string | null; last_name: string; stats: Record<string, number> }>, team: string | null = null): StatsRead => ({
  fileId,
  fileName: `${fileId}.xlsx`,
  asOf: "2026-11-29",
  response: { kind: "numbers", blocks, warnings: [], roster: [], format: "xlsx", route: "text", pages: 0, sport: "football", team } as StatsExtractResponse,
});
const inputs = (rows: EditorRow[], stats: StatsRead[] = [], extra: Partial<UploadInputs> = {}): UploadInputs => ({
  team: { ...EMPTY_TEAM, school: "Harbor Prep", sport: "football" },
  rows,
  stats,
  schedule: null,
  answers: {},
  choices: {},
  dropped: [],
  confirmed: [],
  ...extra,
});

describe("the review table and its checks", () => {
  const roster = rowsOf(
    player("21", "Marcus", "Lee"),
    player("21", "Andre", "Lee"),
    player("10", "Julien", "Moreau", { pronunciations: ["mor-OH"] }),
    player("55", "Owen", "Brandt"),
    player("44", "Diego", "Ferreira"),
    player("9", "Tobi", "Adeyemi-Walsh", { flags: ["unreadable"] }),
  );
  const sheet = statsRead("hp", [
    { jersey: "10", last_name: "Moreau", stats: { pass_yds: 1884 } },
    { jersey: null, last_name: "Ferriera", stats: { tkl: 14, sacks: 2 } },
  ]);

  it("puts a sheet's numbers on the players it names, and none on the rest", () => {
    const table = buildTable(inputs(roster, [sheet]));
    expect(table.statsApplied).toBe(true);
    expect(table.rows.find((row) => row.player.last_name === "Moreau")?.season).toEqual({ season_stats: { pass_yds: 1884 }, season_lines: [], stats_as_of: "2026-11-29" });
    expect(table.rows.find((row) => row.player.last_name === "Brandt")?.season).toBeNull();
    expect(table.loose.map((each) => each.block.last_name)).toEqual(["Ferriera"]);
  });

  it("lists the checks: not on the roster (with the likely match), same number, no stats, names to check", () => {
    const input = inputs(roster, [sheet]);
    const checks = checksFor(input, buildTable(input));
    expect(checks.map((check) => check.tag)).toEqual(["NOT ON ROSTER", "SAME NUMBER", "NO STATS", "CHECK NAMES"]);
    expect(checks[0].head).toBe("#? Ferriera is in the stats but not on the roster.");
    expect(checks[0].options.map((option) => option.label)).toEqual(["Match to #44 Diego Ferreira", "Add as a new player", "Leave him out"]);
    expect(checks[1].head).toBe("Two players wear #21: Marcus Lee and Andre Lee.");
    expect(checks[2].head).toMatch(/^5 players have no stats: #21 Lee/);
    expect(checks[3].head).toBe("1 name may be misread: #9 Adeyemi-Walsh.");
    expect(checksHeading(checks)).toBe("4 THINGS TO CHECK");
    expect(saveLabel(checks)).toBe("Save team (4 unchecked)");
    // Both Lees, Brandt, Ferreira and Adeyemi-Walsh: every player but Moreau, who has stats.
    expect(rowsToLook(checks).size).toBe(5);
  });

  it("matches a loose row to the player picked, and the check says so", () => {
    let input = inputs(roster, [sheet]);
    const check = checksFor(input, buildTable(input))[0];
    input = answer(input, check, check.options[0]);
    const table = buildTable(input);
    expect(table.loose).toEqual([]);
    expect(table.rows.find((row) => row.player.last_name === "Ferreira")?.season?.season_stats).toEqual({ tkl: 14, sacks: 2 });
    expect(checksFor(input, table)[0].done).toBe("Matched to #44 Diego Ferreira");
  });

  it("adds a loose row as a new player with his numbers", () => {
    let input = inputs(roster, [sheet]);
    const check = checksFor(input, buildTable(input))[0];
    input = answer(input, check, check.options[1]);
    const table = buildTable(input);
    const added = table.rows.find((row) => row.player.last_name === "Ferriera");
    expect(added?.player.jersey).toBeNull();
    expect(added?.season?.season_stats).toEqual({ tkl: 14, sacks: 2 });
  });

  it("settles SAME NUMBER by itself once the number is fixed in the table", () => {
    const fixed = roster.map((row, index) => (index === 1 ? { ...row, player: { ...row.player, jersey: "41" } } : row));
    const input = inputs(fixed);
    expect(checksFor(input, buildTable(input)).map((check) => check.tag)).toEqual(["CHECK NAMES"]);
  });

  it("holds back another team's sheet until the announcer says to use it", () => {
    const other = statsRead("mv", [
      { jersey: "3", last_name: "Villanueva", stats: { rush_yds: 900 } },
      { jersey: "4", last_name: "Mbatha", stats: { rush_yds: 300 } },
    ], "Mesa Verde Football");
    const input = inputs(roster, [other]);
    expect(wrongTeams(input)).toEqual([
      {
        fileId: "mv",
        head: "mv.xlsx looks like Mesa Verde Football, not Harbor Prep.",
        body: "Its header says Mesa Verde Football, and 2 of its 2 names aren't on this roster. Nothing from it is in the table yet.",
        useLabel: "It's Harbor Prep, use it",
      },
    ]);
    expect(buildTable(input).statsApplied).toBe(false);
    expect(buildTable({ ...input, confirmed: ["mv"] }).statsApplied).toBe(true);
    expect(wrongTeams({ ...input, dropped: ["mv"] })).toEqual([]);
  });

  it("asks about a JV sheet, and takes its numbers out if told to", () => {
    let input = inputs(roster, [statsRead("jv", [{ jersey: "10", last_name: "Moreau", stats: { pass_yds: 900 } }], "Harbor Prep JV")]);
    const check = checksFor(input, buildTable(input)).find((each) => each.tag === "TEAM NAME")!;
    expect(check.head).toBe('jv.xlsx says "Harbor Prep JV".');
    expect(check.options.map((option) => option.label)).toEqual(["It's varsity, use it", "Remove that file's stats"]);
    input = answer(input, check, check.options[1]);
    expect(buildTable(input).statsApplied).toBe(false);
  });

  it("keeps a saved team's stats when no new sheet is uploaded", () => {
    const saved = [savedRow(player("10", "Julien", "Moreau"), { season_stats: { pass_yds: 1500 }, season_lines: [], stats_as_of: "2026-11-01" })];
    expect(buildTable(inputs(saved)).rows[0].season?.season_stats).toEqual({ pass_yds: 1500 });
  });

  it("counts what was saved", () => {
    const input = inputs(roster, [sheet]);
    expect(savedCounts(buildTable(input), null, 11)).toEqual({ players: 6, withStats: 1, pronunciations: 1, games: 11, missing: 5 });
  });
});

// -----------------------------------------------------------------------------
// "Files are read, then deleted. We never store them." (docs/SPEC.md section 4,
// CLAUDE.md). The upload's routes and its browser code read a file in memory
// and drop it: this fails if any of them gains a file write, a storage write,
// or a log line that could carry what was read.
// -----------------------------------------------------------------------------

describe("the upload never keeps a file", () => {
  const SOURCES = [
    "app/api/rosters/extract/route.ts",
    "app/api/stats/extract/route.ts",
    "app/api/schedule/extract/route.ts",
    "lib/rosters/readUpload.ts",
    "lib/upload/files.ts",
    "lib/upload/readFile.ts",
    "lib/upload/review.ts",
    "lib/upload/checks.ts",
    "lib/upload/save.ts",
    "lib/upload/sentTeam.ts",
    "components/teams/upload/UploadFlow.tsx",
    "components/teams/upload/DropStep.tsx",
  ];
  // What a log line may name: counts, timings and codes. Never the upload, its text, the reply or a name.
  const CONTENT = /\b(upload|text|form|body|extracted|blocks|players|team|games|file|name|raw|reply)\b/;
  /** A blank that could carry content: it names one of those, and isn't just how many there are. */
  const unsafeBlank = (expression: string) => CONTENT.test(expression) && !/\.length\s*$/.test(expression.trim());

  it("writes no file, touches no storage, and logs no content", async () => {
    const { readFileSync } = await import("node:fs");
    for (const path of SOURCES) {
      const source = readFileSync(path, "utf8");
      expect(source, path).not.toMatch(/from "node:fs|from "fs|writeFile|createWriteStream/);
      expect(source, path).not.toMatch(/localStorage|sessionStorage|indexedDB/);
      expect(source, path).not.toMatch(/console\.log\(/);
      // Every log call is a fixed [Spotter] line whose only blanks are counts, times and codes.
      const lines = source.split("\n");
      lines.forEach((line, index) => {
        if (!/console\.(info|error|warn)\(/.test(line)) return;
        const call = `${line}${lines[index + 1] ?? ""}`;
        expect(call, `${path}:${index + 1}`).toMatch(/console\.(info|error|warn)\(\s*`\[Spotter\]/);
        const blanks = [...call.matchAll(/\$\{([^}]*)\}/g)].map((match) => match[1]);
        expect(blanks.filter(unsafeBlank), `${path}:${index + 1}`).toEqual([]);
      });
    }
  });
});

describe("several roster files", () => {
  const p = (jersey: string, first: string, last: string): RosterPlayer => ({ ...BLANK_PLAYER, jersey, first_name: first, last_name: last });

  it("keeps two players with one name and number from the same file, and a player in two files once", async () => {
    const { combineRosters } = await import("@/lib/upload/review");
    const rows = combineRosters(
      [],
      [{ players: [p("21", "Marcus", "Lee"), p("21", "Andre", "Lee"), p("10", "Julien", "Moreau")] }, { players: [p("10", "Julien", "Moreau"), p("55", "Owen", "Brandt")] }],
      "football",
    );
    expect(rows.map((row) => `${row.player.first_name} ${row.player.last_name}`)).toEqual(["Marcus Lee", "Andre Lee", "Julien Moreau", "Owen Brandt"]);
  });
});

describe("a stats row that could be two players", () => {
  it("asks which #21 Lee he is, and puts his numbers on the one picked", () => {
    const rows = rowsOf(player("21", "Marcus", "Lee"), player("21", "Andre", "Lee"));
    let input = inputs(rows, [statsRead("hp", [{ jersey: "21", last_name: "Lee", stats: { rush_yds: 943 } }])]);
    const check = checksFor(input, buildTable(input)).find((each) => each.tag === "WHICH PLAYER")!;
    expect(check.head).toBe("#21 Lee in the stats could be Marcus Lee or Andre Lee.");
    expect(check.options.map((option) => option.label)).toEqual(["Match to #21 Marcus Lee", "Match to #21 Andre Lee", "Leave him out"]);
    input = answer(input, check, check.options[1]);
    const table = buildTable(input);
    expect(table.rows.map((row) => row.season?.season_stats ?? null)).toEqual([null, { rush_yds: 943 }]);
  });
});

describe("reading again with other roster files", () => {
  it("keeps the pronunciations and starter ticks typed in the table, by surname and number", async () => {
    const { carryEdits } = await import("@/lib/upload/review");
    const typed = savedRow(player("55", "Owen", "Brandt"), null);
    const before = [{ ...typed, edited: true, player: { ...typed.player, pronunciations: ["BRANT"], starter: true } }, savedRow(player("9", "Tobi", "Webb"), null)];
    const next = rowsOf(player("55", "Owen", "Brandt"), player("9", "Tobi", "Webb", { pronunciations: ["WEB"] }));
    const carried = carryEdits(next, before);
    expect(carried[0].player).toMatchObject({ pronunciations: ["BRANT"], starter: true });
    // Untouched rows keep what the new file says.
    expect(carried[1].player.pronunciations).toEqual(["WEB"]);
  });
});

describe("a player added from the stats and then edited", () => {
  it("stays one row, with his numbers, even once renamed", () => {
    const sheet = statsRead("hp", [{ jersey: null, last_name: "Ferriera", stats: { tkl: 14 } }]);
    let input = inputs(rowsOf(player("10", "Julien", "Moreau")), [sheet]);
    const check = checksFor(input, buildTable(input))[0];
    input = answer(input, check, check.options.find((option) => option.label === "Add as a new player")!);
    const added = buildTable(input).rows.find((row) => row.key.startsWith("added:"))!;
    // The table edits him (UploadFlow keeps the edited row): a new surname that no longer matches the sheet.
    input = { ...input, rows: [...input.rows, { ...added, player: { ...added.player, last_name: "Ferreira" } }] };
    const rows = buildTable(input).rows.filter((row) => row.key.startsWith("added:"));
    expect(rows).toHaveLength(1);
    expect(rows[0].player.last_name).toBe("Ferreira");
    expect(rows[0].season?.season_stats).toEqual({ tkl: 14 });
  });
});
