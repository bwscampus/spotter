import { BLANK_PLAYER, hasSeasonStats, replaceWithImport, type EditorRow, type SavedSeason, type TeamDraft } from "@/lib/rosters/editor";
import { playerIdentity } from "@/lib/rosters/identity";
import type { RosterPlayer, Sport } from "@/lib/rosters/types";
import { defaultSpotMode } from "@/lib/rosters/reviewPlayers";
import { rowProblem } from "@/lib/schedule/review";
import type { ScheduleDraft } from "@/lib/schedule/normalize";
import { matchStats, rowKey } from "@/lib/stats/matchStats";
import type { LineBlock, NumberBlock, StatsExtractResponse } from "@/lib/stats/types";
import type { Json } from "@/lib/json";
import { checkSheet, levelWord, type SheetCheck } from "./sheetTeam";

// =============================================================================
// The upload's review (design: T-Upload, Review): the table that will be
// saved, worked out from what was read and what the announcer has decided.
// Nothing here is kept between calls: the table, the checks and the counts are
// all derived again from the same inputs, so an edit in the table (a number
// fixed) can settle a check by itself.
// =============================================================================

/** One stats sheet as it was read. `asOf` is the day it was read, the stats' date. */
export interface StatsRead {
  fileId: string;
  fileName: string;
  response: StatsExtractResponse;
  asOf: string;
}

/** What to do with a stats row that found nobody on the roster. */
export type BlockChoice = { kind: "match"; rowKey: string } | { kind: "add" } | { kind: "leave" };

export interface UploadInputs {
  team: TeamDraft;
  /** The table: the roster read, or the saved one on an update, as edited since. */
  rows: EditorRow[];
  stats: StatsRead[];
  /** The schedule read, if one was. */
  schedule: ScheduleDraft[] | null;
  /** Checks the announcer has answered: check id -> what the panel says now ("Kept both on #21"). */
  answers: Record<string, string>;
  /** Stats rows on nobody, by blockId, and what was decided for each. */
  choices: Record<string, BlockChoice>;
  /** Stats files taken out ("Remove that file"). */
  dropped: string[];
  /** Stats files that looked like another team's, used anyway ("It's Harbor Prep, use it"). */
  confirmed: string[];
}

type Block = NumberBlock | LineBlock;

export function blockId(fileId: string, block: Block): string {
  return `${fileId}:${rowKey(block)}`;
}

/** A stats file's check against the team, from its own rows matched against the table alone. */
export function sheetCheckFor(read: StatsRead, inputs: Pick<UploadInputs, "team" | "rows">): SheetCheck {
  const players = inputs.rows.map((row) => ({ id: row.key, jersey: row.player.jersey, last_name: row.player.last_name }));
  const blocks: Block[] = read.response.blocks;
  const result = matchStats(players, blocks);
  return checkSheet({
    sheetTeam: read.response.team ?? null,
    school: inputs.team.school,
    level: inputs.team.level,
    matched: result.matched.length,
    total: blocks.length,
  });
}

/** Whether a stats file's numbers go in the table: not taken out, and not another team's unless said so. */
function inUse(read: StatsRead, inputs: UploadInputs): boolean {
  if (inputs.dropped.includes(read.fileId)) return false;
  return sheetCheckFor(read, inputs).kind !== "other" || inputs.confirmed.includes(read.fileId);
}

/** One stats row that found nobody. */
export interface LooseBlock {
  id: string;
  fileName: string;
  block: Block;
}

export interface ReviewTable {
  /** The rows to show and save, players added from the stats included, each with the season it will save. */
  rows: EditorRow[];
  /** Stats rows still on nobody (no choice yet, or "Leave him out"). */
  loose: LooseBlock[];
  /** Any stats file is in use: then a player with no row in them has no stats. */
  statsApplied: boolean;
}

/** Numbers merge (the first sheet wins a key); lines come from the first sheet that has some. */
function mergeSeason(before: SavedSeason | null, block: Block, asOf: string): SavedSeason {
  if ("stats" in block) {
    const earlier = before?.season_stats && typeof before.season_stats === "object" && !Array.isArray(before.season_stats) ? (before.season_stats as Record<string, Json>) : {};
    return { season_stats: { ...(block.stats as Record<string, Json>), ...earlier }, season_lines: before?.season_lines ?? [], stats_as_of: asOf };
  }
  return { season_stats: before?.season_stats ?? null, season_lines: before?.season_lines.length ? before.season_lines : [...block.lines], stats_as_of: asOf };
}

/** A player made from a stats row ("Add as a new player"): jersey and surname, nothing else. Keyed by the row, so it stays the same row. */
function addedRow(id: string, block: Block, sport: TeamDraft["sport"]): EditorRow {
  const player = { ...BLANK_PLAYER, jersey: block.jersey?.replace(/^#/, "").trim() || null, last_name: block.last_name };
  return {
    key: `added:${id}`,
    player: { ...player, spot_mode: defaultSpotMode(null, sport || null) },
    spotModeChosen: false,
    season: null,
    edited: true,
    pronunciationsAtStart: 0,
    heardAsAtStart: 0,
  };
}

export function buildTable(inputs: UploadInputs): ReviewTable {
  const active = inputs.stats.filter((read) => inUse(read, inputs));
  if (active.length === 0) return { rows: inputs.rows, loose: [], statsApplied: false };

  const seasons = new Map<string, SavedSeason>();
  const added: EditorRow[] = [];
  const loose: LooseBlock[] = [];
  const players = inputs.rows.map((row) => ({ id: row.key, jersey: row.player.jersey, last_name: row.player.last_name }));

  for (const read of active) {
    const blocks: Block[] = read.response.blocks;
    const result = matchStats(players, blocks);
    for (const { player, block } of result.matched) seasons.set(player.id, mergeSeason(seasons.get(player.id) ?? null, block, read.asOf));
    for (const { block } of result.unmatched) {
      const id = blockId(read.fileId, block);
      const choice = inputs.choices[id];
      if (choice?.kind === "match" && inputs.rows.some((row) => row.key === choice.rowKey)) {
        seasons.set(choice.rowKey, mergeSeason(seasons.get(choice.rowKey) ?? null, block, read.asOf));
      } else if (choice?.kind === "add") {
        // Once edited, the added player is a real row (UploadFlow's edit): his numbers go on it, not on a second copy.
        const kept = inputs.rows.find((row) => row.key === `added:${id}`);
        if (kept) seasons.set(kept.key, mergeSeason(seasons.get(kept.key) ?? null, block, read.asOf));
        else added.push({ ...addedRow(id, block, inputs.team.sport), season: mergeSeason(null, block, read.asOf) });
      } else {
        loose.push({ id, fileName: read.fileName, block });
      }
    }
  }

  // A new sheet replaces the old numbers: a player it doesn't name has none (as set_season_stats did).
  const rows = [...inputs.rows.map((row) => ({ ...row, season: seasons.get(row.key) ?? null })), ...added];
  return { rows, loose, statsApplied: true };
}

/**
 * The table after the roster files are read: every file's players, in the
 * order read. A player in two files (same surname and number) is kept once;
 * two in one file are two players (brothers can share a number across
 * offense and defense), and SAME NUMBER asks about them. A player
 * already on the table (a saved team being updated) keeps his pronunciations,
 * spotting setting, starter tick and season stats; a stats sheet in the same
 * upload replaces the stats later (buildTable). With no roster file, the
 * table is what it was.
 */
export function combineRosters(previous: EditorRow[], rosters: ReadonlyArray<{ players: RosterPlayer[] }>, sport: Sport | null): EditorRow[] {
  if (rosters.length === 0) return previous;
  const seen = new Set<string>();
  const players: RosterPlayer[] = [];
  for (const read of rosters) {
    const inThisFile = new Set<string>();
    for (const player of read.players) {
      const id = playerIdentity(player);
      if (seen.has(id)) continue;
      inThisFile.add(id);
      players.push(player);
    }
    for (const id of inThisFile) seen.add(id);
  }
  const before = new Map(previous.map((row) => [playerIdentity(row.player), row]));
  return replaceWithImport(previous, players, sport).map((row) => {
    const old = before.get(playerIdentity(row.player));
    if (!old) return row;
    return { ...row, season: old.season, player: { ...row.player, ...(old.player.starter ? { starter: true } : {}) } };
  });
}

/**
 * Reading again after "Back to files" with different roster files: what was
 * typed in the review table (pronunciations, starter ticks) goes onto the
 * same players in the new table, by surname and number.
 */
export function carryEdits(next: EditorRow[], before: readonly EditorRow[]): EditorRow[] {
  const typed = new Map(before.filter((row) => row.edited).map((row) => [playerIdentity(row.player), row]));
  return next.map((row) => {
    const old = typed.get(playerIdentity(row.player));
    if (!old) return row;
    return { ...row, edited: true, player: { ...row.player, pronunciations: old.player.pronunciations, starter: old.player.starter } };
  });
}

/** The schedule rows that can be saved, and the ones that can't (no date, no opponent). */
export function scheduleParts(schedule: ScheduleDraft[] | null): { keep: ScheduleDraft[]; leftOut: ScheduleDraft[] } {
  const rows = schedule ?? [];
  return { keep: rows.filter((row) => rowProblem(row) === null), leftOut: rows.filter((row) => rowProblem(row) !== null) };
}

export interface SavedCounts {
  players: number;
  withStats: number;
  pronunciations: number;
  games: number;
  /** Players still with no pronunciation. */
  missing: number;
}

export function savedCounts(table: ReviewTable, schedule: ScheduleDraft[] | null, savedGames: number | null): SavedCounts {
  const rows = table.rows.filter((row) => row.player.last_name.trim().length > 0);
  const pronounced = rows.filter((row) => row.player.pronunciations.length > 0).length;
  return {
    players: rows.length,
    withStats: rows.filter((row) => hasSeasonStats(row.season)).length,
    pronunciations: pronounced,
    games: schedule ? scheduleParts(schedule).keep.length : (savedGames ?? 0),
    missing: rows.length - pronounced,
  };
}

/** "Harbor Prep · Football · 16 of 48 players shown". */
export function foundText(school: string, sportLabel: string, shown: number, total: number): string {
  return `${school} · ${sportLabel} · ${shown === total ? `${total} ${total === 1 ? "player" : "players"}` : `${shown} of ${total} players shown`}`;
}

export { levelWord };
