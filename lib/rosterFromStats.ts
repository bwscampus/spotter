import { statRowIsPlayer } from "./samePlayer";
import type { ReadFile } from "./upload/problems";
import type { Player } from "./upload/types";

// A season's stats name every player, so they can start a team when there's no
// roster (Jed, Dec 29: an announcer's stats PDF was turned away with "We
// couldn't find a roster in that file"). Positions, classes and heights stay
// blank until a roster comes.

/** A name line that's the team's, not a player's. */
const NOT_A_PLAYER = /^(team|totals?|team totals?|opponents?|opp|opponents? totals?|others?|bench|tm)$/i;

/** Stats sheets print 1 as "01"; no jersey says that. "00" is a jersey, so it stays as printed. */
const jersey = (number: string | null) => number?.replace(/^0(?=[1-9]$)/, "") ?? null;

/** The players a file's stats tables name, by number, each once. Another season's are left out: career tables name people who've gone. */
export function playersInStats(file: ReadFile): Player[] {
  const players: Player[] = [];
  for (const table of file.answer.stats) {
    if (table.scope !== "season") continue;
    for (const row of table.rows) {
      const last = row.last?.trim() || row.first?.trim() || "";
      if (!last || NOT_A_PLAYER.test([row.first, row.last].filter(Boolean).join(" ").trim())) continue;
      if (players.some((player) => statRowIsPlayer(row, player))) continue;
      const none = { position: null, grade: null, height: null, weight: null, pronunciation: null, highSchool: null };
      players.push({ number: jersey(row.number), first: row.last?.trim() ? (row.first?.trim() ?? "") : "", last, ...none, unsure: false });
    }
  }
  return players.sort(
    (a, b) =>
      (a.number === null ? 1 : 0) - (b.number === null ? 1 : 0) || Number(a.number) - Number(b.number) || (b.number?.length ?? 0) - (a.number?.length ?? 0),
  );
}

/** Enough names to be a team's stats, and not one player's page. */
const LEAST_PLAYERS = 5;

export const FROM_STATS = "The players came from the stats. Add the roster for positions, classes and heights.";
/** Seen on real sheets: the stats say 00 and the jersey is 0. */
export const CHECK_00 = "Check number 00: some stats print 0 that way.";
export const fromStatsNotes = (players: readonly { number?: string | null; jersey?: string | null }[]) =>
  players.some((player) => (player.number ?? player.jersey) === "00") ? [FROM_STATS, CHECK_00] : [FROM_STATS];

/** The files with a roster among them, when only their stats could make one. `made`: that's what happened. */
export function withRoster(files: readonly ReadFile[]): { files: readonly ReadFile[]; made: boolean } {
  if (files.some(({ answer }) => answer.kinds.includes("roster") && answer.players.length > 0)) return { files, made: false };
  let best: { file: ReadFile; players: Player[] } | null = null;
  for (const file of files) {
    const players = playersInStats(file);
    if (players.length >= LEAST_PLAYERS && players.length > (best?.players.length ?? 0)) best = { file, players };
  }
  if (!best) return { files, made: false };
  const { file: from, players } = best;
  return {
    files: files.map((file) => (file === from ? { ...file, answer: { ...file.answer, kinds: [...file.answer.kinds, "roster" as const], players } } : file)),
    made: true,
  };
}
