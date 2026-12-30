import { MAX_FACT_CHARS, MAX_FACTS } from "@/lib/cards/cardFace";

// =============================================================================
// A team's players as the team page shows and edits them (SPEC, "Individual
// Team Section"; Jed, Dec 1): #, name (position and pronunciation under it),
// year, height and weight, stats and storylines. Plain functions: what an edit
// may hold, and the undo/redo history, tested without a browser.
// =============================================================================

export interface PlayerRow {
  id: string;
  /** The player's place on the team (roster_players.sort_order), so an undone delete goes back where it was. */
  sortOrder?: number;
  jersey: string | null;
  first: string | null;
  last: string;
  position: string | null;
  grade: string | null;
  height: string | null;
  weight: string | null;
  /** "mar-TEE-nez", or null when there's none yet. */
  pronunciation: string | null;
  /** One line per stat line ("Rushing: ATT 88, YDS 455"). */
  stats: string[];
  /** The storylines (roster_players.facts), at most MAX_FACTS. */
  storylines: string[];
}

/** A player's stat lines: at most 6, each at most 400 characters (a college sheet's 21 columns are about 240, with points last) (also lib/firstTeam.ts's limits). Here, not there, so the browser's bundle never reaches the upload engine. */
export const MAX_STAT_LINES = 6;
export const MAX_STAT_LINE_CHARS = 400;

export type PlayerPatch = Partial<Omit<PlayerRow, "id" | "sortOrder">>;
export type TextField = "jersey" | "first" | "last" | "position" | "grade" | "height" | "weight" | "pronunciation";
export type ListField = "stats" | "storylines";

export const TEXT_FIELDS: readonly TextField[] = ["jersey", "first", "last", "position", "grade", "height", "weight", "pronunciation"];
export const LIST_FIELDS: readonly ListField[] = ["stats", "storylines"];

/** The limits save_roster enforces (0012, 0029), so an edit that saves here also saves through it. */
const TEXT_MAX: Record<TextField, number> = {
  jersey: 4,
  first: 80,
  last: 80,
  position: 40,
  grade: 20,
  height: 20,
  weight: 20,
  pronunciation: 60,
};
const LIST_MAX: Record<ListField, { lines: number; chars: number }> = {
  stats: { lines: MAX_STAT_LINES, chars: MAX_STAT_LINE_CHARS },
  storylines: { lines: MAX_FACTS, chars: MAX_FACT_CHARS },
};

/** "Pronunciation": in hyphenated syllables, the stressed one in capitals (Jed, Dec 1). */
export const PRONUNCIATION_EXAMPLE = "mar-TEE-nez";
export const PRONUNCIATION_HINT = "Syllables with hyphens, the stressed one in capitals.";

const NOT_A_NUMBER = "That isn't a number. Leave it empty if they don't have one yet.";

const oneLine = (value: string) => value.replace(/\s+/g, " ").trim();

export type CleanEdit = { ok: true; patch: PlayerPatch } | { ok: false; message: string };

/**
 * An edit as it may be saved: every text trimmed to one line and its limit,
 * every list one entry per line (blank lines dropped) and capped, and a last
 * name always there. Unknown fields are dropped.
 */
export function cleanPlayerEdit(input: unknown): CleanEdit {
  if (typeof input !== "object" || input === null) return { ok: false, message: "That edit couldn't be read." };
  const raw = input as Record<string, unknown>;
  const patch: PlayerPatch = {};
  for (const field of TEXT_FIELDS) {
    if (!(field in raw)) continue;
    const value = raw[field];
    if (value !== null && typeof value !== "string") return { ok: false, message: "That edit couldn't be read." };
    const typed = value === null ? "" : oneLine(value);
    // A number typed as "#12" or "No. 12" is 12, and one with no digit in it isn't a number (as on an upload, lib/upload/normalize.ts).
    const text = field === "jersey" ? typed.replace(/^(?:#|no\.?|number)\s*(?=\d|$)|\s*\*+$/gi, "") : typed;
    if (field === "jersey" && text !== "" && !/\d/.test(text)) return { ok: false, message: NOT_A_NUMBER };
    if (text.length > TEXT_MAX[field]) return { ok: false, message: `Keep it to ${TEXT_MAX[field]} characters.` };
    if (field === "last") {
      // One name, typed in the first box, is the player's name.
      if (text === "" && !patch.first) return { ok: false, message: "A player needs a name." };
      patch.last = text || patch.first!;
      if (text === "") patch.first = null;
    } else {
      patch[field] = text === "" ? null : text;
    }
  }
  for (const field of LIST_FIELDS) {
    if (!(field in raw)) continue;
    const value = raw[field];
    const lines = (Array.isArray(value) ? value : typeof value === "string" ? value.split("\n") : null)?.map((line) =>
      typeof line === "string" ? oneLine(line) : "",
    );
    if (!lines) return { ok: false, message: "That edit couldn't be read." };
    const kept = lines.filter(Boolean);
    const { lines: most, chars } = LIST_MAX[field];
    if (kept.length > most) return { ok: false, message: `At most ${most} ${field === "stats" ? "stat lines" : "storylines"}.` };
    if (kept.some((line) => line.length > chars)) return { ok: false, message: `Keep each line to ${chars} characters.` };
    patch[field] = kept;
  }
  return { ok: true, patch };
}

/** A new player from the Add player line: a last name at least. */
export function cleanNewPlayer(input: unknown): { ok: true; player: Omit<PlayerRow, "id"> } | { ok: false; message: string } {
  const edit = cleanPlayerEdit(input);
  if (!edit.ok) return edit;
  if (!edit.patch.last) return { ok: false, message: "A player needs a name." };
  const order = (input as Record<string, unknown>).sortOrder;
  return {
    ok: true,
    player: {
      ...(typeof order === "number" && Number.isInteger(order) && order >= 0 && order < 10_000 ? { sortOrder: order } : {}),
      jersey: edit.patch.jersey ?? null,
      first: edit.patch.first ?? null,
      last: edit.patch.last,
      position: edit.patch.position ?? null,
      grade: edit.patch.grade ?? null,
      height: edit.patch.height ?? null,
      weight: edit.patch.weight ?? null,
      pronunciation: edit.patch.pronunciation ?? null,
      stats: edit.patch.stats ?? [],
      storylines: edit.patch.storylines ?? [],
    },
  };
}

/** "Marcus Okafor", or the last name alone. */
export function playerName(player: Pick<PlayerRow, "first" | "last">): string {
  return player.first ? `${player.first} ${player.last}` : player.last;
}

/** "6'1\" / 185", either half alone, or "". Short, so the row stays one line. */
export function heightWeight(player: Pick<PlayerRow, "height" | "weight">): string {
  return [player.height, player.weight].filter(Boolean).join(" / ");
}

/** What a patch changes back to: the same fields as they were on `player`. */
export function before(player: PlayerRow, patch: PlayerPatch): PlayerPatch {
  return Object.fromEntries(Object.keys(patch).map((key) => [key, player[key as keyof PlayerPatch]])) as PlayerPatch;
}

/** The numbers two or more players wear, in the grid's order ("0" and "00" are different numbers). */
export function sharedNumbers(players: readonly Pick<PlayerRow, "jersey">[]): string[] {
  const seen = new Map<string, number>();
  for (const { jersey } of players) if (jersey) seen.set(jersey, (seen.get(jersey) ?? 0) + 1);
  return [...seen].filter(([, n]) => n > 1).map(([jersey]) => jersey);
}

// ---------------------------------------------------------------------------
// Undo and redo (Jed, Dec 1: edits and deletes, not uploads). Each step is
// enough to do it or undo it again: an edit keeps both values, a delete keeps
// the whole player and where it was.
// ---------------------------------------------------------------------------

export type Step =
  | { kind: "edit"; id: string; before: PlayerPatch; after: PlayerPatch }
  | { kind: "delete"; player: PlayerRow; index: number }
  | { kind: "add"; player: PlayerRow; index: number };

export interface History {
  done: Step[];
  undone: Step[];
}

export const EMPTY_HISTORY: History = { done: [], undone: [] };

/** How many steps back undo goes. */
export const MAX_HISTORY = 100;

export function record(history: History, step: Step): History {
  return { done: [...history.done, step].slice(-MAX_HISTORY), undone: [] };
}

/** The step to undo, and the history once it's undone; null when there's nothing to undo. */
export function undoStep(history: History): { step: Step; history: History } | null {
  const step = history.done.at(-1);
  if (!step) return null;
  return { step, history: { done: history.done.slice(0, -1), undone: [...history.undone, step] } };
}

export function redoStep(history: History): { step: Step; history: History } | null {
  const step = history.undone.at(-1);
  if (!step) return null;
  return { step, history: { done: [...history.done, step], undone: history.undone.slice(0, -1) } };
}

/** The same step the other way round: undoing an edit is the edit back, undoing a delete is putting the player back. */
export function inverse(step: Step): Step {
  switch (step.kind) {
    case "edit":
      return { kind: "edit", id: step.id, before: step.after, after: step.before };
    case "delete":
      return { kind: "add", player: step.player, index: step.index };
    case "add":
      return { kind: "delete", player: step.player, index: step.index };
  }
}

/** The players once `step` is done. */
export function applyStep(players: readonly PlayerRow[], step: Step): PlayerRow[] {
  switch (step.kind) {
    case "edit":
      return players.map((player) => (player.id === step.id ? { ...player, ...step.after } : player));
    case "delete":
      return players.filter((player) => player.id !== step.player.id);
    case "add": {
      const next = players.filter((player) => player.id !== step.player.id);
      next.splice(Math.min(step.index, next.length), 0, step.player);
      return next;
    }
  }
}
