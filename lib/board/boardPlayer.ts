import { factsOf, titleCase } from "@/lib/cards/cardFace";
import { lineText, type StatLine } from "@/lib/cards/lines";
import type { WatchlistPlayer } from "@/lib/watchlist";
import type { BoardPlayer, Pron } from "./types";

// =============================================================================
// One saved player turned into what the board draws. Run when a game is built
// or its rosters are refreshed, never while a game is being called.
// =============================================================================

/** The most stat lines an open box shows. */
export const MAX_LINES = 3;

/** In the number block when the roster gave no jersey. */
const NO_JERSEY = "–";

/**
 * Which player this is. The saved row's id when there is one, so the board,
 * the speech engine and a booth partner's laptop all mean the same player.
 */
export function boardKey(player: Pick<WatchlistPlayer, "rosterId" | "side" | "jersey" | "last_name">): string {
  return player.rosterId ?? `${player.side}|${(player.jersey ?? "").trim()}|${player.last_name.trim()}`;
}

/** Football's season line comes in groups (passing, rushing, ...). Each group is one line on the box. */
function groupLines(season: StatLine): string[] {
  const groups = new Map<number, StatLine>();
  for (const item of season) {
    const group = item.group ?? 0;
    groups.set(group, [...(groups.get(group) ?? []), item]);
  }
  return [...groups.keys()].sort((a, b) => a - b).map((group) => lineText(groups.get(group)!));
}

function pronOf(player: WatchlistPlayer): Pron | null {
  const face = player.face;
  if (!face || (!face.before && !face.stressed && !face.after)) return null;
  return { before: face.before, stressed: face.stressed, after: face.after };
}

function linesOf(player: WatchlistPlayer): string[] {
  const face = player.face;
  const fromNumbers = face && face.season.length > 0 ? groupLines(face.season) : [];
  const written = face?.seasonText ? face.seasonText.split("\n") : [];
  const lines = fromNumbers.length > 0 ? fromNumbers : written.length > 0 ? written : player.stat_lines;
  return lines.map((line) => line.trim()).filter((line) => line.length > 0).slice(0, MAX_LINES);
}

export function toBoardPlayer(player: WatchlistPlayer, spotted: boolean): BoardPlayer {
  const pos = (player.position ?? "").trim();
  return {
    key: boardKey(player),
    side: player.side,
    no: (player.jersey ?? "").trim() || NO_JERSEY,
    first: titleCase(player.first_name ?? ""),
    last: titleCase(player.last_name),
    pron: pronOf(player),
    pos,
    meta: [pos, player.grade, player.height, player.weight].map((part) => (part ?? "").trim()).filter(Boolean).join(" · "),
    lines: linesOf(player),
    scoring: lineText(player.face?.scoring ?? []),
    facts: [...factsOf(player.face)],
    priority: player.priority ?? 0,
    // Ticked on the upload; with none ticked, the board takes the stat leaders (lib/board/layout.ts).
    starter: player.starter === true,
    spotted,
  };
}

/** Jersey order, with "00" before "0" (docs/SPEC.md section 6). A missing number goes last. */
export function byNumber(a: Pick<BoardPlayer, "no" | "last">, b: Pick<BoardPlayer, "no" | "last">): number {
  const rank = (no: string) => (no === "00" ? -1 : /^\d+$/.test(no) ? Number(no) : Number.POSITIVE_INFINITY);
  return rank(a.no) - rank(b.no) || a.last.localeCompare(b.last);
}

/** A board player read back out of storage, trusted only once it reads as one. */
export function isBoardPlayer(value: unknown): value is BoardPlayer {
  if (typeof value !== "object" || value === null) return false;
  const player = value as Partial<BoardPlayer>;
  const strings = [player.key, player.no, player.first, player.last, player.pos, player.meta, player.scoring];
  const pron = player.pron;
  return (
    strings.every((text) => typeof text === "string") &&
    (player.side === "H" || player.side === "A") &&
    (pron === null || (typeof pron === "object" && [pron?.before, pron?.stressed, pron?.after].every((part) => typeof part === "string"))) &&
    Array.isArray(player.lines) &&
    player.lines.every((line) => typeof line === "string") &&
    Array.isArray(player.facts) &&
    player.facts.every((fact) => typeof fact === "string") &&
    typeof player.priority === "number" &&
    typeof player.starter === "boolean" &&
    typeof player.spotted === "boolean"
  );
}
