import { onlyGameWords } from "@/lib/live/gameWords";
import type { LogRow } from "@/lib/matching/matchLog";
import { REPEAT_SUPPRESSION_MS } from "@/lib/matching/matcher";
import { SOUNDS_ALIKE_RATIO } from "@/lib/sameNames";

// =============================================================================
// The game's counts for the Post-Game Screen (SPEC; Jed, Dec 5), kept in the
// browser's memory while the game is live: for each player, how often the name
// was said, how often their tile opened by voice and by hand, how often a
// hearing came close and was held back, and how often a tile voice opened was
// closed right away. Player ids and counts only: never a name, a number or a
// word the mic heard.
//
// The board tells it about opens and closes as they happen (TECH_RULES rule 1:
// a map update, nothing awaited, fetched or stored), and the matcher's log
// rows reach it after paint. Saving it is somebody else's job
// (lib/recap/checkpoint.ts, off the voice path, and End game).
// =============================================================================

export type OpenHow = "tap" | "call" | "partner";
/** components/live/boardWriter.ts's CloseHow. */
export type CloseHow = "x" | "key" | "board";

export interface TallyRow {
  /** roster_players.id */
  id: string;
  /** Times the matcher heard the name (or a number that named them), less the ones it took back. */
  said: number;
  /** Tiles voice opened. */
  opened: number;
  /** Tiles a tap or click opened. */
  tapped: number;
  /** Hearings that came close to the name and opened nothing. */
  heldBack: number;
  /** Tiles voice opened that were closed with a key, or with × within CLOSED_FAST_MS. */
  closedFast: number;
}

export interface TallySnapshot {
  /** Every tile opened, by voice, by hand, or by a booth partner's laptop (Jed, Dec 6: Tiles shown counts them). */
  tiles: number;
  players: TallyRow[];
}

/** A tile voice opened and × closed this soon was a wrong tile (Jed, Dec 5). */
export const CLOSED_FAST_MS = 2000;
/** A hearing this close to opening a tile counts as held back (Jed, Dec 5: "very close only"). */
export const HELD_BACK_RATIO = SOUNDS_ALIKE_RATIO;

type Count = Exclude<keyof TallyRow, "id">;
const COUNTS: readonly Count[] = ["said", "opened", "tapped", "heldBack", "closedFast"];

export interface Tally {
  /** A closed tile opened. `now` is any clock that only goes forward (performance.now()). */
  opened(playerId: string, how: OpenHow, now: number): void;
  /** An open tile closed. A fourth tile, the matcher or a board switch taking it down ("board") never counts against it. */
  closed(playerId: string, how: CloseHow, now: number): void;
  /**
   * The matcher's rows for one result, as the live screen logs them. `idOfSlot`
   * turns the matcher's players into the board's ids (lib/live/voice.ts), and
   * `picks` are the players who open when a shared last name is said alone.
   */
  heard(rows: readonly LogRow[], idOfSlot: ReadonlyMap<string, string>, picks: ReadonlySet<string>): void;
  snapshot(): TallySnapshot;
  /** Goes up with every change, so a saver can tell there is something new. */
  version(): number;
}

/** Each entry's players ("Carter" to the ids of Carter#0, Carter#1), worked out once per game. */
const entryIds = new WeakMap<ReadonlyMap<string, string>, Map<string, string[]>>();
function idsOfEntry(idOfSlot: ReadonlyMap<string, string>, entry: string): string[] {
  let byEntry = entryIds.get(idOfSlot);
  if (!byEntry) {
    byEntry = new Map();
    for (const [key, id] of idOfSlot) {
      const name = key.slice(0, key.lastIndexOf("#"));
      byEntry.set(name, [...(byEntry.get(name) ?? []), id]);
    }
    entryIds.set(idOfSlot, byEntry);
  }
  return byEntry.get(entry) ?? [];
}

/** The players a name counts for: all who share it, or only the announcer's pick among them (the voice step's own rule). */
function counted(ids: readonly string[], picks: ReadonlySet<string>): string[] {
  const all = [...new Set(ids)];
  return all.length > 1 && all.some((id) => picks.has(id)) ? all.filter((id) => picks.has(id)) : all;
}

const keyOf = (slots: readonly string[]) => [...slots].sort().join("|");
const narrower = (inner: readonly string[], outer: readonly string[]) => inner.length < outer.length && inner.every((slot) => outer.includes(slot));

export function createTally(start?: TallySnapshot | null): Tally {
  const players = new Map<string, TallyRow>();
  let tiles = start?.tiles ?? 0;
  let changes = 0;
  for (const row of start?.players ?? []) players.set(row.id, { ...row });

  /** When voice opened each tile that's still open. */
  const voiceOpenedAt = new Map<string, number>();
  /** The last few names counted, for a number that narrows one ("Williams… number ten"). */
  const recent: { slots: readonly string[]; ids: string[]; at: number }[] = [];
  /** Repeats counted for the same players since their last match: one of them takes a retracted match's place. */
  const repeats = new Map<string, number>();

  const add = (id: string, count: Count, by: number) => {
    let row = players.get(id);
    if (!row) {
      row = { id, said: 0, opened: 0, tapped: 0, heldBack: 0, closedFast: 0 };
      players.set(id, row);
    }
    row[count] = Math.max(0, row[count] + by);
    changes += 1;
  };

  return {
    opened(id, how, now) {
      tiles += 1;
      if (how === "call") {
        voiceOpenedAt.set(id, now);
        add(id, "opened", 1);
      } else if (how === "partner") {
        // A booth partner's open counts as a tile shown, never as this mic's (Jed, Dec 6).
        voiceOpenedAt.delete(id);
      } else {
        voiceOpenedAt.delete(id);
        add(id, "tapped", 1);
      }
    },

    closed(id, how, now) {
      const at = voiceOpenedAt.get(id);
      voiceOpenedAt.delete(id);
      if (at === undefined || how === "board") return;
      if (how === "key" || now - at <= CLOSED_FAST_MS) add(id, "closedFast", 1);
    },

    heard(rows, idOfSlot, picks) {
      // The players a "retracted" or "wrong" row just took back, when a repeat already counted takes their place:
      // the matcher writes that repeat again as a match on the very next row.
      let promoted: string | null = null;
      for (const row of rows) {
        const expecting = promoted;
        promoted = null;

        if (row.type === "near_miss") {
          // A name alone that came within reach: not a number, not a hearing dropped on purpose, not a game word.
          if (row.reason || row.cue || onlyGameWords(row.word)) continue;
          if (!(row.score >= row.threshold * HELD_BACK_RATIO)) continue;
          for (const id of counted(idsOfEntry(idOfSlot, row.name), picks)) add(id, "heldBack", 1);
          continue;
        }

        const slots = row.slots ?? [];
        if (slots.length === 0) continue;
        const key = keyOf(slots);
        const ids = counted(
          slots.map((slot) => idOfSlot.get(slot)).filter((id): id is string => Boolean(id)),
          picks,
        );

        if (row.type === "match") {
          if (expecting === key) continue;
          const at = Date.parse(row.at);
          const wider = recent.findLast((r) => Math.abs(at - r.at) < REPEAT_SUPPRESSION_MS && narrower(slots, r.slots));
          if (wider) {
            // One mention, now of fewer players: the others lose it, and nobody is counted twice.
            for (const id of wider.ids) if (!ids.includes(id)) add(id, "said", -1);
            for (const id of ids) if (!wider.ids.includes(id)) add(id, "said", 1);
            wider.slots = slots;
            wider.ids = ids;
          } else {
            for (const id of ids) add(id, "said", 1);
            recent.push({ slots, ids, at });
            if (recent.length > 8) recent.shift();
          }
          repeats.set(key, 0);
        } else if (row.type === "repeat") {
          for (const id of ids) add(id, "said", 1);
          repeats.set(key, (repeats.get(key) ?? 0) + 1);
        } else if (row.type === "retracted" || row.type === "wrong") {
          for (const id of ids) add(id, "said", -1);
          const waiting = repeats.get(key) ?? 0;
          if (waiting > 0) {
            repeats.set(key, waiting - 1);
            promoted = key;
          }
        }
      }
    },

    snapshot() {
      return { tiles, players: [...players.values()].filter((row) => COUNTS.some((count) => row[count] > 0)).map((row) => ({ ...row })) };
    },

    version: () => changes + tiles,
  };
}
