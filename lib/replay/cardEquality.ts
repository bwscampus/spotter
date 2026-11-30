import { playerKey } from "@/lib/cards/playerKey";
import type { GameSnapshot } from "@/lib/game/snapshot";
import { toDeepgramResults, type ResultRecord } from "@/lib/log/records";
import { replayableLog, sharedLogProblem } from "@/lib/log/sharedReplay";
import type { LogRow } from "@/lib/matching/matchLog";
import { SpotterEngine } from "@/lib/matching/SpotterEngine";
import { buildJerseyIndex } from "@/lib/rosters/buildWatchlist";
import { isSport } from "@/lib/rosters/types";
import type { WatchlistEntry, WatchlistPlayer } from "@/lib/watchlist";

// =============================================================================
// Replays a saved log through the card path and records every frame: who was
// up, in what order, and when. Tests use it to hold a change to the card path
// (booth partners' screen, the scoring cue, the shared log's scrub) to
// exactly the cards the engine alone puts up.
//
// The card path here is the real one: SpotterEngine.process on every result
// the log recorded, interims included, and markSlotWrong wherever the
// announcer took a card down. Nothing goes to the network and nothing is
// written anywhere.
// =============================================================================

/** One write to the cards: who is up after it, newest first, by playerKey. */
export interface CardFrame {
  /** Which record in the log caused it. */
  record: number;
  at: number;
  cause: "result" | "takedown" | "rosters";
  cards: string[];
}

export interface CardReplay {
  frames: CardFrame[];
  /** Takedowns in the log the replay could not place on a card (a game saved before cards existed). */
  unplacedTakedowns: number;
}

export type FrameDifference = { index: number; off: CardFrame | null; on: CardFrame | null } | null;

export class CardLogError extends Error {}

/** Every record in a downloaded .json log, or a shared one (scrub 3 and later), in order. Throws CardLogError on anything else. */
export function logRecords(input: unknown): readonly Record<string, unknown>[] {
  const problem = sharedLogProblem(input);
  if (problem) throw new CardLogError(problem);
  const raw = replayableLog(input);
  const file = typeof raw === "object" && raw !== null ? (raw as Record<string, unknown>) : null;
  if (!file || file.format !== "spotter-v3-log") throw new CardLogError("This is not a Spotter V3 log.");
  if (file.version !== 1) throw new CardLogError(`This log is version ${String(file.version)}; this reads version 1.`);
  if (!Array.isArray(file.records)) throw new CardLogError("This log has no records.");
  const records = file.records.filter(
    (record): record is Record<string, unknown> => typeof record === "object" && record !== null,
  );
  if (!records.some((record) => record.kind === "game")) throw new CardLogError("This log has no game in it.");
  if (!records.some((record) => record.kind === "result")) throw new CardLogError("This log has no results in it.");
  return records;
}

/** Replays the log through the card path. */
export function replayCards(records: readonly Record<string, unknown>[]): CardReplay {
  const frames: CardFrame[] = [];
  let unplacedTakedowns = 0;
  let engine: SpotterEngine | null = null;
  let slotKeys = new Map<WatchlistPlayer, string>();
  let shown: WatchlistPlayer[] = [];
  let clock = 0;

  const show = (players: WatchlistPlayer[], record: number, at: number, cause: CardFrame["cause"]) => {
    shown = players;
    frames.push({ record, at, cause, cards: players.map((player) => playerKey(player)) });
  };

  for (let index = 0; index < records.length; index++) {
    const record = records[index];
    const at = typeof record.at === "number" ? record.at : clock;
    clock = Math.max(clock, at);

    if (record.kind === "game") {
      const snapshot = record.snapshot as Partial<GameSnapshot> | undefined;
      const watchlist: WatchlistEntry[] = Array.isArray(snapshot?.watchlist) ? snapshot.watchlist : [];
      // A new watchlist is a new engine, and the screen clears (LiveScreen).
      engine = new SpotterEngine(watchlist, {
        sport: isSport(snapshot?.sport) ? snapshot.sport : null,
        teamCues: Array.isArray(snapshot?.teamCues) ? snapshot.teamCues : [],
      });
      slotKeys = new Map([...buildJerseyIndex(watchlist).byKey.values()].map((slot) => [slot.player, slot.key]));
      show([], index, at, "rosters");
      continue;
    }

    if (!engine) continue;

    if (record.kind === "result") {
      const results = toDeepgramResults(record as unknown as ResultRecord);
      const connectionId = typeof record.connectionId === "number" ? record.connectionId : 1;
      const outcome = engine.process(results, connectionId, at, at);
      if (outcome.display) show(outcome.display.players, index, at, "result");
      continue;
    }

    if (record.kind === "row") {
      const row = record.row as Partial<LogRow> | undefined;
      if (row?.type !== "wrong" || row.reason !== "announcer_said_wrong") continue;
      // The card the announcer took down, found by the slot the row names.
      const slots = row.slots ?? [];
      const slot = shown.findIndex((player) => slots.includes(slotKeys.get(player) ?? ""));
      if (slot < 0) {
        unplacedTakedowns += 1;
        continue;
      }
      const outcome = engine.markSlotWrong(slot, at);
      if (outcome.display) show(outcome.display.players, index, at, "takedown");
    }
  }

  return { frames, unplacedTakedowns };
}

/** The first frame where two replays put up different cards, or null when every frame matches. */
export function firstDifference(off: readonly CardFrame[], on: readonly CardFrame[]): FrameDifference {
  const length = Math.max(off.length, on.length);
  for (let index = 0; index < length; index++) {
    const a = off[index] ?? null;
    const b = on[index] ?? null;
    if (!a || !b || !sameFrame(a, b)) return { index, off: a, on: b };
  }
  return null;
}

function sameFrame(a: CardFrame, b: CardFrame): boolean {
  return (
    a.record === b.record &&
    a.at === b.at &&
    a.cause === b.cause &&
    a.cards.length === b.cards.length &&
    a.cards.every((card, index) => card === b.cards[index])
  );
}
