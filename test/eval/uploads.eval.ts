import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { expect, it } from "vitest";
import { createOpenRouterClient } from "@/lib/ai/openrouter";
import { readUpload } from "@/lib/upload/read";
import type { Player, ScheduleGame, StatTable, UploadKind } from "@/lib/upload/types";

// =============================================================================
// How well the upload engine reads a folder of files. Each file is read on its
// own, the way the endpoint reads it, and scored against what it should say:
// expected.json in the folder (the made-up fixtures), or <file>.truth.json
// beside each real file (kept off the repo: .gitignore). The console table
// carries counts only, never a name (TECH_RULES 4); the report beside the
// files adds which file is which.
//
//   npm run eval:uploads -- ~/Downloads/test-uploads
//   npm run eval:uploads -- test/fixtures/uploads
// =============================================================================

type Truth = {
  kinds: UploadKind[];
  level?: string;
  players?: Partial<Player>[];
  columns?: string[];
  rows?: { number: string | null; first: string | null; last: string | null; values: (string | null)[] }[];
  /** Several tables, each found by its name: a spotting board's stats, which it prints by player. */
  tables?: { name: string; columns: string[]; rows: NonNullable<Truth["rows"]> }[];
  schedule?: Partial<ScheduleGame>[];
  /** The team: its name and mascot as StatCast keeps them, and whether a color should come back. */
  team?: { school: string | null; mascot: string | null; color?: boolean };
};

const folder = process.env.UPLOAD_EVAL_DIR;

/** Compared loosely: case, accents, curly quotes and spacing aside. */
const flat = (value: unknown) =>
  value === null || value === undefined
    ? ""
    : String(value).normalize("NFKD").replace(/[̀-ͯ]/g, "").replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/\s+/g, " ").trim().toLowerCase();

/** The same person: the whole name compared, so "Juan Carlos | Lopez" and "Juan | Carlos Lopez" agree. */
const sameName = (a: { first?: string | null; last?: string | null }, b: { first?: string | null; last?: string | null }) =>
  flat(`${a.first ?? ""} ${a.last ?? ""}`) === flat(`${b.first ?? ""} ${b.last ?? ""}`);

/** Each column's place: the nth column of that name, since a sheet can have three "PCT"s. */
function columnPlaces(columns: string[]): string[] {
  const seen = new Map<string, number>();
  return columns.map((column) => {
    const name = flat(column);
    const n = seen.get(name) ?? 0;
    seen.set(name, n + 1);
    return `${name}#${n}`;
  });
}

function scorePlayers(found: Player[], truth: Partial<Player>[]) {
  let names = 0;
  let numbers = 0;
  let fields = 0;
  let fieldTotal = 0;
  const used = new Set<number>();
  for (const want of truth) {
    const i = found.findIndex((got, k) => !used.has(k) && sameName(got, want));
    if (i < 0) continue;
    used.add(i);
    names++;
    if (flat(found[i].number) === flat(want.number)) numbers++;
    for (const key of ["position", "grade", "height", "weight", "pronunciation"] as const) {
      if (!(key in want)) continue;
      fieldTotal++;
      if (flat(found[i][key]) === flat(want[key])) fields++;
    }
  }
  return { names, numbers, fields, fieldTotal, extra: found.length - used.size, total: truth.length };
}

function scoreStats(tables: StatTable[], truth: Truth) {
  const rows = truth.rows ?? [];
  const columns = columnPlaces(truth.columns ?? []);
  let cells = 0;
  let total = 0;
  let rowsFound = 0;
  for (const want of rows) {
    total += want.values.length;
    for (const table of tables) {
      const got = table.rows.find((row) => sameName(row, want));
      if (!got) continue;
      rowsFound++;
      const cols = columnPlaces(table.columns);
      want.values.forEach((value, c) => {
        const k = cols.indexOf(columns[c]);
        if (k >= 0 && flat(got.values[k]) === flat(value)) cells++;
      });
      break;
    }
  }
  const foundRows = tables.reduce((sum, table) => sum + table.rows.length, 0);
  return { rowsFound, rows: rows.length, extraRows: Math.max(0, foundRows - rowsFound), cells, total };
}

/** Every table scored against the one of its name, added up. */
function scoreTables(tables: StatTable[], truth: NonNullable<Truth["tables"]>) {
  const sum = { rowsFound: 0, rows: 0, extraRows: 0, cells: 0, total: 0 };
  for (const want of truth) {
    const score = scoreStats(
      tables.filter((table) => flat(table.name) === flat(want.name)),
      { kinds: [], ...want },
    );
    for (const key of Object.keys(sum) as (keyof typeof sum)[]) sum[key] += score[key];
  }
  const named = new Set(truth.map((want) => flat(want.name)));
  for (const table of tables) if (!named.has(flat(table.name))) sum.extraRows += table.rows.length;
  return sum;
}

function scoreSchedule(found: ScheduleGame[], truth: Partial<ScheduleGame>[]) {
  let games = 0;
  let fields = 0;
  let fieldTotal = 0;
  truth.forEach((want, i) => {
    // The opponent as printed may carry its town or the venue ("Banning (Wilmington, CA)", "Laney @ Mt. SAC").
    const sameOpponent = (game: ScheduleGame) => flat(game.opponent).startsWith(flat(want.opponent)) || flat(want.opponent).startsWith(flat(game.opponent));
    const got = found.find((game, k) => k === i && sameOpponent(game)) ?? found.find(sameOpponent) ?? found[i];
    if (!got) return;
    if (sameOpponent(got)) games++;
    for (const key of ["date", "score", "site", "league"] as const) {
      if (!(key in want)) continue;
      fieldTotal++;
      // A score is the same score with or without its brackets and spaces: "(W) 28 - 14" is "W 28-14".
      const loose = (value: unknown) => (key === "score" ? flat(value).replace(/[^a-z0-9]/g, "") : flat(value));
      if (loose(got[key]) === loose(want[key])) fields++;
    }
  });
  return { games, total: truth.length, fields, fieldTotal, extra: Math.max(0, found.length - truth.length) };
}

/** "right / right / right" for the team's name, mascot and whether it has a color, with what was read when it's wrong. */
function scoreTeam(found: { school: string | null; mascot: string | null; color: string | null }, want: NonNullable<Truth["team"]>): string {
  const mark = (got: string | null, expected: string | null) => (flat(got) === flat(expected) ? "right" : `"${got ?? ""}"`);
  const color = want.color === undefined ? "–" : Boolean(found.color) === want.color ? "right" : found.color ? `"${found.color}"` : "none";
  return `${mark(found.school, want.school)} / ${mark(found.mascot, want.mascot)} / ${color}`;
}

const ratio = (n: number, d: number) => (d === 0 ? "–" : `${n}/${d}`);

it.runIf(Boolean(folder))("reads every file in the folder", async () => {
  const apiKey = process.env.OPENROUTER_API_KEY?.trim();
  expect(apiKey, "OPENROUTER_API_KEY isn't set (npm run eval:uploads loads .env.local)").toBeTruthy();
  const dir = resolve(folder!.replace(/^~(?=\/|$)/, process.env.HOME ?? "~"));
  const expected: Record<string, Truth> = existsSync(join(dir, "expected.json")) ? JSON.parse(readFileSync(join(dir, "expected.json"), "utf8")) : {};
  const names = readdirSync(dir)
    .filter((name) => !name.startsWith(".") && !name.endsWith(".json") && !name.startsWith("upload-eval-"))
    .sort();
  const client = createOpenRouterClient(apiKey!);

  const runs = await Promise.all(
    names.map(async (name, n) => {
      const truthPath = join(dir, `${name}.truth.json`);
      const truth: Truth | undefined = expected[name] ?? (existsSync(truthPath) ? JSON.parse(readFileSync(truthPath, "utf8")) : undefined);
      const started = Date.now();
      const { result, totals } = await readUpload([{ bytes: new Uint8Array(readFileSync(join(dir, name))) }], { client });
      return { n, name, truth, result, totals, seconds: (Date.now() - started) / 1000 };
    }),
  );

  const lines = [
    "| # | Should be | Read as | Team: name / mascot / color | Players: names / numbers / other fields / extra | Stats: rows / cells / extra rows | Schedule: games / fields / extra | Problems | Time | Cost |",
    "|---|---|---|---|---|---|---|---|---|---|",
  ];
  for (const { n, truth, result, totals, seconds } of runs) {
    const file = result.files[0];
    const should = `${truth?.kinds.join("+") ?? "no truth"}${truth?.level ? ` (${truth.level})` : ""}`;
    const cost = `$${totals.costUsd.toFixed(3)}`;
    if (!file.ok) {
      lines.push(`| ${n + 1} | ${should} | failed: ${file.code} | | | | | | ${seconds.toFixed(1)} s | ${cost} |`);
      continue;
    }
    const players = truth?.players ? scorePlayers(file.players, truth.players) : null;
    const stats = truth?.tables ? scoreTables(file.stats, truth.tables) : truth?.rows ? scoreStats(file.stats, truth) : null;
    const schedule = truth?.schedule ? scoreSchedule(file.schedule, truth.schedule) : null;
    const counts = new Map<string, number>();
    for (const problem of result.problems) counts.set(problem.code, (counts.get(problem.code) ?? 0) + 1);
    const problems = [...counts].map(([code, count]) => `${code} ×${count}`).join(", ");
    const cells = [
      String(n + 1),
      should,
      file.kinds.join("+") || "nothing",
      truth?.team ? scoreTeam(file.team, truth.team) : "–",
      players
        ? `${ratio(players.names, players.total)} / ${ratio(players.numbers, players.names)} / ${ratio(players.fields, players.fieldTotal)} / ${players.extra}`
        : `${file.players.length} found`,
      stats ? `${ratio(stats.rowsFound, stats.rows)} / ${ratio(stats.cells, stats.total)} / ${stats.extraRows}` : `${file.stats.length} tables`,
      schedule
        ? `${ratio(schedule.games, schedule.total)} / ${ratio(schedule.fields, schedule.fieldTotal)} / ${schedule.extra}`
        : `${file.schedule.length} games`,
      problems || "none",
      `${seconds.toFixed(1)} s`,
      cost,
    ];
    lines.push(`| ${cells.join(" | ")} |`);
  }
  const key = runs.map(({ n, name }) => `${n + 1}. ${name}`).join("\n");
  const stamp = new Date().toISOString().replace(/[:.]/g, "-");
  const out = join(dir, `upload-eval-${stamp}.md`);
  writeFileSync(out, `${lines.join("\n")}\n\nFiles:\n${key}\n`);
  if (process.env.UPLOAD_EVAL_RAW === "1") {
    for (const { n, result } of runs) writeFileSync(join(dir, `upload-eval-${stamp}-raw-${n + 1}.json`), JSON.stringify(result, null, 2));
  }
  // UPLOAD_EVAL_BATCH=1: the whole folder again as one upload, the way the endpoint takes it, for the checks across files.
  if (process.env.UPLOAD_EVAL_BATCH === "1") {
    const started = Date.now();
    const { result, totals } = await readUpload(
      names.slice(0, 10).map((name) => ({ bytes: new Uint8Array(readFileSync(join(dir, name))) })),
      { client },
    );
    const problems = result.problems.map((problem) => {
      if (problem.code === "not_on_roster") return `not_on_roster (file ${problem.row.file + 1})`;
      if (problem.code === "duplicate_number") return `duplicate_number ${problem.number} (file ${problem.players[0].file + 1})`;
      if (problem.code === "unsure_name") return `unsure_name (file ${problem.player.file + 1})`;
      return `${problem.code} (files ${problem.files.map((file) => file + 1).join(", ")})`;
    });
    const seconds = ((Date.now() - started) / 1000).toFixed(1);
    const read = result.files.filter((file) => file.ok).length;
    const batch = `As one upload of ${Math.min(10, names.length)} files: ${seconds} s, $${totals.costUsd.toFixed(3)}, ${read} read.\nProblems: ${problems.join("; ") || "none"}`;
    writeFileSync(out, `${lines.join("\n")}\n\n${batch}\n\nFiles:\n${key}\n`);
    lines.push("", batch);
  }
  // The console gets counts only; which file is which is in the report beside the files.
  console.log(`\n${lines.join("\n")}\n\nReport: ${out}`);
});
