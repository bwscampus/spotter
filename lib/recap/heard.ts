import { onlyGameWords } from "@/lib/live/gameWords";
import type { LogRow } from "@/lib/matching/matchLog";
import { normalizeWord } from "@/lib/matching/matcher";
import { spokenForms } from "@/lib/rosters/spokenForms";
import { HELD_BACK_RATIO } from "./tally";
import { canTeach, type TeachPlayer } from "./teach";
import type { MissedRow } from "./view";

// =============================================================================
// What the mic wrote when it nearly heard a name, for the Post-Game Screen's
// "Teach it" (Jed, Dec 5). Read from this browser's own match log
// (lib/matching/matchLog.ts), so it's only known on the laptop that called the
// game, and it stays there: a spelling leaves the laptop only when the
// announcer taps Teach on it (TECH_RULES).
// =============================================================================

/** A last name as the matcher groups players by it: "Roberts Jr." and "roberts" are one. */
export function nameKey(lastName: string): string {
  return spokenForms(lastName)[0] ?? normalizeWord(lastName);
}

/**
 * For each name that was held back, the spellings the mic wrote for it, by
 * nameKey: the one written most first (the latest on a tie). The same rows
 * the game's "held back" count is made of (lib/recap/tally.ts).
 */
export function heardSpellings(rows: readonly LogRow[]): Map<string, string[]> {
  const counts = new Map<string, Map<string, number>>();
  for (const row of rows) {
    if (row.type !== "near_miss" || row.reason || row.cue) continue;
    if (!(row.score >= row.threshold * HELD_BACK_RATIO)) continue;
    const word = row.word.trim().toLowerCase();
    if (!word || onlyGameWords(word)) continue;
    const key = nameKey(row.name);
    const words = counts.get(key) ?? new Map<string, number>();
    // Set again so the latest spelling is last, and wins a tie below.
    const seen = (words.get(word) ?? 0) + 1;
    words.delete(word);
    words.set(word, seen);
    counts.set(key, words);
  }
  const best = new Map<string, string[]>();
  for (const [key, words] of counts) {
    const latestFirst = [...words].reverse();
    // A stable sort: among spellings written equally often, the latest stays first.
    best.set(
      key,
      latestFirst.sort(([, a], [, b]) => b - a).map(([word]) => word),
    );
  }
  return best;
}

/**
 * The Teach offers for the missed list, by player id: for each player a
 * hearing was held back on, the spelling this laptop's log has most for the
 * name that's safe to teach (lib/recap/teach.ts). `rows` are the game's rows
 * from the browser's log; with none (another laptop), there are no offers.
 */
export function teachOffers(
  rows: readonly LogRow[],
  missed: readonly MissedRow[],
  teams: { home: readonly TeachPlayer[]; away: readonly TeachPlayer[] },
): Record<string, string> {
  const spellings = heardSpellings(rows);
  const offers: Record<string, string> = {};
  if (spellings.size === 0) return offers;
  for (const { player, heldBack } of missed) {
    if (heldBack === 0) continue;
    // The most-written spelling that's safe to teach: one that sounds like another player is passed over for the next.
    const spelling = (spellings.get(nameKey(player.last)) ?? []).find((word) => canTeach(word, player.id, teams.home, teams.away) === null);
    if (spelling) offers[player.id] = spelling;
  }
  return offers;
}
