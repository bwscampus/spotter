import { statLabel, numberSport } from "@/lib/cards/sportStats";
import { hasSeasonStats, type EditorRow } from "@/lib/rosters/editor";
import type { PlayerFlag } from "@/lib/rosters/types";
import { fold, matchStats } from "@/lib/stats/matchStats";
import { gameDay } from "@/lib/game/drafts";
import { blockId, scheduleParts, sheetCheckFor, type BlockChoice, type ReviewTable, type UploadInputs } from "./review";
import { levelWord } from "./sheetTeam";

// =============================================================================
// "Things to check" beside the review table (design: T-Upload, Review). The
// design's four (not on the roster, same number, no stats, team name), plus
// two this build adds: names the reader may have misread (Jed, Dec 1: the
// matcher's other safety settings are applied quietly, but a misread name
// must never slip through), and schedule rows too broken to save.
// Every check can be answered, and saving with some unanswered is allowed.
// =============================================================================

export type CheckEffect = { kind: "answer" } | { kind: "choose"; blockId: string; choice: BlockChoice } | { kind: "drop"; fileId: string };

export interface CheckOption {
  label: string;
  /** What the check says once this is picked: "✓ Kept both on #21". */
  result: string;
  effect: CheckEffect;
}

export interface Check {
  id: string;
  tag: "NOT ON ROSTER" | "WHICH PLAYER" | "SAME NUMBER" | "NO STATS" | "TEAM NAME" | "CHECK NAMES" | "SCHEDULE";
  head: string;
  body: string;
  options: CheckOption[];
  /** The answer picked, or null while it's still to check. */
  done: string | null;
  /** The table rows it is about, shown amber while it's open. */
  rowKeys: string[];
}

/** Claude's own doubts about a name, and the grounding check's (lib/rosters/types.ts). */
const DOUBTFUL: readonly PlayerFlag[] = ["unreadable", "not_in_source", "missing_jersey", "ambiguous_last_name"];

const label = (row: EditorRow) => `#${row.player.jersey?.trim() || "?"} ${row.player.last_name}`;
const fullName = (row: EditorRow) => [row.player.first_name, row.player.last_name].filter(Boolean).join(" ");
const numbered = (row: EditorRow) => `#${row.player.jersey?.trim() || "?"} ${fullName(row)}`;

/** "#55 Brandt, #64 Ibarra and 3 more". */
function listOf(rows: readonly EditorRow[], most = 5): string {
  const shown = rows.slice(0, most).map(label);
  const more = rows.length - shown.length;
  return more > 0 ? `${shown.join(", ")} and ${more} more` : shown.join(", ");
}

/** "Marcus Lee and Andre Lee", "A, B and C". */
function andList(names: readonly string[]): string {
  return names.length <= 1 ? (names[0] ?? "") : `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`;
}

/** Edit distance, for "Match to #44 Diego Ferreira" when the sheet spelled him a little differently. */
function distance(a: string, b: string): number {
  const row = Array.from({ length: b.length + 1 }, (_, index) => index);
  for (let i = 1; i <= a.length; i += 1) {
    let previous = row[0];
    row[0] = i;
    for (let j = 1; j <= b.length; j += 1) {
      const above = row[j];
      row[j] = Math.min(row[j] + 1, row[j - 1] + 1, previous + (a[i - 1] === b[j - 1] ? 0 : 1));
      previous = above;
    }
  }
  return row[b.length];
}

/** The roster player a loose stats row most likely is: a close spelling, or failing that the same number. */
export function likelyPlayer(rows: readonly EditorRow[], block: { jersey: string | null; last_name: string }): EditorRow | null {
  const surname = fold(block.last_name);
  let best: EditorRow | null = null;
  let bestScore = 3;
  for (const row of rows) {
    const score = distance(fold(row.player.last_name), surname);
    if (score < bestScore) {
      best = row;
      bestScore = score;
    }
  }
  if (best) return best;
  const jersey = block.jersey?.replace(/^#/, "").trim();
  return jersey ? (rows.find((row) => row.player.jersey?.trim() === jersey) ?? null) : null;
}

/** Players a stats row could be when the roster has more than one of him (two #21 Lees). */
export function samePlayers(rows: readonly EditorRow[], block: { jersey: string | null; last_name: string }): EditorRow[] {
  const surname = fold(block.last_name);
  const jersey = block.jersey?.replace(/^#/, "").trim() || null;
  const named = rows.filter((row) => fold(row.player.last_name) === surname);
  const onNumber = jersey ? named.filter((row) => row.player.jersey?.trim() === jersey) : named;
  return onNumber.length > 1 ? onNumber : named.length > 1 && !jersey ? named : [];
}

/** "14 TKL, 2 SACKS in HP_stats.xlsx." */
function statsSummary(block: { stats?: Record<string, number>; lines?: string[] }, sport: string, fileName: string): string {
  const numbers = numberSport(sport);
  if (block.stats && numbers) {
    const parts = Object.entries(block.stats)
      .filter(([, value]) => value !== 0)
      .slice(0, 2)
      .map(([key, value]) => `${value} ${statLabel(numbers, key as never)}`);
    if (parts.length > 0) return `${parts.join(", ")} in ${fileName}.`;
  }
  if (block.lines?.length) return `"${block.lines[0]}" in ${fileName}.`;
  return `In ${fileName}.`;
}

export function checksFor(inputs: UploadInputs, table: ReviewTable): Check[] {
  const checks: Check[] = [];
  const done = (id: string) => inputs.answers[id] ?? null;
  const pronoun = inputs.team.gender === "girls" ? "her" : "him";

  // NOT ON ROSTER: every stats row that found nobody, answered or not.
  const players = inputs.rows.map((row) => ({ id: row.key, jersey: row.player.jersey, last_name: row.player.last_name }));
  for (const read of inputs.stats) {
    if (inputs.dropped.includes(read.fileId)) continue;
    const check = sheetCheckFor(read, inputs);
    if (check.kind === "other" && !inputs.confirmed.includes(read.fileId)) continue;
    const blocks: Array<(typeof read.response.blocks)[number]> = read.response.blocks;
    for (const { block } of matchStats(players, blocks).unmatched) {
      const id = blockId(read.fileId, block);
      const who = `#${block.jersey?.replace(/^#/, "").trim() || "?"} ${block.last_name}`;
      const leave: CheckOption = { label: `Leave ${pronoun} out`, result: "Left out", effect: { kind: "choose", blockId: id, choice: { kind: "leave" } } };
      // On the roster more than once: which one is he?
      const twins = samePlayers(inputs.rows, block);
      if (twins.length > 1) {
        checks.push({
          id: `loose:${id}`,
          tag: "WHICH PLAYER",
          head: `${who} in the stats could be ${andList(twins.map(fullName)).replace(/ and ([^,]+)$/, " or $1")}.`,
          body: statsSummary(block as never, inputs.team.sport, read.fileName),
          options: [
            ...twins.map((row) => ({
              label: `Match to ${numbered(row)}`,
              result: `Matched to ${numbered(row)}`,
              effect: { kind: "choose" as const, blockId: id, choice: { kind: "match" as const, rowKey: row.key } },
            })),
            leave,
          ],
          done: done(`loose:${id}`),
          rowKeys: twins.map((row) => row.key),
        });
        continue;
      }
      const near = likelyPlayer(inputs.rows, block);
      const options: CheckOption[] = [
        ...(near
          ? [{ label: `Match to ${numbered(near)}`, result: `Matched to ${numbered(near)}`, effect: { kind: "choose" as const, blockId: id, choice: { kind: "match" as const, rowKey: near.key } } }]
          : []),
        { label: "Add as a new player", result: "Added as a new player", effect: { kind: "choose", blockId: id, choice: { kind: "add" } } },
        leave,
      ];
      checks.push({
        id: `loose:${id}`,
        tag: "NOT ON ROSTER",
        head: `${who} is in the stats but not on the roster.`,
        body: statsSummary(block as never, inputs.team.sport, read.fileName),
        options,
        done: done(`loose:${id}`),
        rowKeys: [],
      });
    }
    // TEAM NAME: a sheet for another level of this school.
    if (check.kind === "level") {
      const id = `level:${read.fileId}`;
      const ours = levelWord(inputs.team.level);
      checks.push({
        id,
        tag: "TEAM NAME",
        head: `${read.fileName} says "${check.sheetTeam}".`,
        body: `This roster is ${ours}. Using ${levelWord(check.sheetLevel)} stats would put the wrong numbers on your board.`,
        options: [
          { label: `It's ${ours}, use it`, result: `Using it as ${ours}`, effect: { kind: "answer" } },
          { label: "Remove that file's stats", result: "Removed", effect: { kind: "drop", fileId: read.fileId } },
        ],
        done: done(id),
        rowKeys: [],
      });
    }
  }

  // SAME NUMBER: "0" and "00" are different numbers.
  const byNumber = new Map<string, EditorRow[]>();
  for (const row of table.rows) {
    const jersey = row.player.jersey?.trim();
    if (!jersey || !row.player.last_name.trim()) continue;
    byNumber.set(jersey, [...(byNumber.get(jersey) ?? []), row]);
  }
  for (const [jersey, rows] of byNumber) {
    if (rows.length < 2) continue;
    const id = `dup:${jersey}`;
    const count = rows.length === 2 ? "Two" : String(rows.length);
    checks.push({
      id,
      tag: "SAME NUMBER",
      head: `${count} players wear #${jersey}: ${andList(rows.map(fullName))}.`,
      body: "If one changed numbers, fix it in the table. Some schools do repeat numbers across offense and defense.",
      options: [
        { label: `Keep ${rows.length === 2 ? "both" : "all"} on #${jersey}`, result: `Kept ${rows.length === 2 ? "both" : "all"} on #${jersey}`, effect: { kind: "answer" } },
        { label: "I'll fix the number in the table", result: "Fix the number in the table", effect: { kind: "answer" } },
      ],
      done: done(id),
      rowKeys: rows.map((row) => row.key),
    });
  }

  // NO STATS: only once a stats sheet is in.
  if (table.statsApplied) {
    const none = table.rows.filter((row) => row.player.last_name.trim() && !hasSeasonStats(row.season));
    if (none.length > 0) {
      checks.push({
        id: "nostats",
        tag: "NO STATS",
        head: `${none.length} ${none.length === 1 ? "player has" : "players have"} no stats: ${listOf(none)}.`,
        body: "Normal for linemen. Their boxes will show position, grade and size only.",
        options: [{ label: "That's fine, keep them", result: "Kept without stats", effect: { kind: "answer" } }],
        done: done("nostats"),
        rowKeys: none.map((row) => row.key),
      });
    }
  }

  // CHECK NAMES: what the reader wasn't sure of. Editing a row clears its doubt (lib/rosters/editor.ts).
  const doubtful = table.rows.filter((row) => row.player.flags.some((flag) => DOUBTFUL.includes(flag)));
  if (doubtful.length > 0) {
    checks.push({
      id: "names",
      tag: "CHECK NAMES",
      head: `${doubtful.length === 1 ? "1 name" : `${doubtful.length} names`} may be misread: ${listOf(doubtful)}.`,
      body: "The reader wasn't sure of these. Check them against the original and fix them in the table.",
      options: [{ label: "I've checked them", result: "Checked", effect: { kind: "answer" } }],
      done: done("names"),
      rowKeys: doubtful.map((row) => row.key),
    });
  }

  // SCHEDULE: rows with no date or no opponent can't be saved.
  const { leftOut } = scheduleParts(inputs.schedule);
  if (leftOut.length > 0) {
    const which = leftOut.slice(0, 3).map((row) => (row.date ? `${gameDay(row.date)}` : row.opponent.trim() || "a game"));
    checks.push({
      id: "schedule",
      tag: "SCHEDULE",
      head: `${leftOut.length === 1 ? "1 schedule row" : `${leftOut.length} schedule rows`} couldn't be read: ${andList(which)}${leftOut.length > 3 ? " and more" : ""}.`,
      body: "Each game needs a date and an opponent. They'll be left out; upload a clearer copy to add them.",
      options: [{ label: "That's fine, leave them out", result: "Left out", effect: { kind: "answer" } }],
      done: done("schedule"),
      rowKeys: [],
    });
  }

  return checks;
}

/** The announcer picked an answer. */
export function answer(inputs: UploadInputs, check: Check, option: CheckOption): UploadInputs {
  const next: UploadInputs = { ...inputs, answers: { ...inputs.answers, [check.id]: option.result } };
  if (option.effect.kind === "choose") next.choices = { ...inputs.choices, [option.effect.blockId]: option.effect.choice };
  if (option.effect.kind === "drop") next.dropped = [...inputs.dropped, option.effect.fileId];
  return next;
}

/** "4 THINGS TO CHECK", or "ALL CHECKED". */
export function checksHeading(checks: readonly Check[]): string {
  const left = checks.filter((check) => check.done === null).length;
  if (checks.length === 0 || left === 0) return "ALL CHECKED";
  return `${left} ${left === 1 ? "THING" : "THINGS"} TO CHECK`;
}

/** "Save team (2 unchecked)". */
export function saveLabel(checks: readonly Check[]): string {
  const left = checks.filter((check) => check.done === null).length;
  return left > 0 ? `Save team (${left} unchecked)` : "Save team";
}

/** Rows to show amber: any open check is about them. */
export function rowsToLook(checks: readonly Check[]): Set<string> {
  return new Set(checks.filter((check) => check.done === null).flatMap((check) => check.rowKeys));
}

/** A stats sheet that looks like another team's: the blocking alert above the table. */
export interface WrongTeam {
  fileId: string;
  head: string;
  body: string;
  useLabel: string;
}

export function wrongTeams(inputs: UploadInputs): WrongTeam[] {
  const school = inputs.team.school.trim();
  const found: WrongTeam[] = [];
  for (const read of inputs.stats) {
    if (inputs.dropped.includes(read.fileId) || inputs.confirmed.includes(read.fileId)) continue;
    const check = sheetCheckFor(read, inputs);
    if (check.kind !== "other") continue;
    found.push({
      fileId: read.fileId,
      head: check.sheetTeam ? `${read.fileName} looks like ${check.sheetTeam}, not ${school}.` : `${read.fileName} doesn't look like ${school}.`,
      body: `${check.sheetTeam ? `Its header says ${check.sheetTeam}, and ${check.unmatched}` : `${check.unmatched}`} of its ${check.total} names aren't on this roster. Nothing from it is in the table yet.`,
      useLabel: `It's ${school}, use it`,
    });
  }
  return found;
}
