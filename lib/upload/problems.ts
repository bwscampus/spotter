import { plain, statRowIsPlayer } from "@/lib/samePlayer";
import { sameSchool, sameSport } from "@/lib/sameTeam";
import type { FileAnswer } from "./normalize";
import type { PlayerRef, Problem, StatRowRef } from "./types";

// =============================================================================
// The checks Jed asked for (Dec 1), worked out in code from what was read, so
// they're the same every time:
//   - not_on_roster: a stats row with no player on a roster in the same upload
//   - duplicate_number: one number on two players in one roster. Flagged, never
//     merged: brothers on offense and defense can share it (DEV_NOTES)
//   - level_mismatch: one school, two levels (JV and varsity)
//   - different_team: a file about another school
//   - unsure_name: a name the model couldn't read clearly
// "Players with no stats" is deliberately not a problem (Jed, Dec 1).
// =============================================================================

export { plain, sameSchool, sameSport, statRowIsPlayer };

export type ReadFile = { index: number; answer: FileAnswer };

export function findProblems(files: readonly ReadFile[]): Problem[] {
  return [...rosterProblems(files), ...notOnRoster(files), ...teamProblems(files)];
}

function rosterProblems(files: readonly ReadFile[]): Problem[] {
  const problems: Problem[] = [];
  for (const { index, answer } of files) {
    const byNumber = new Map<string, PlayerRef[]>();
    answer.players.forEach((player, i) => {
      if (player.unsure) problems.push({ code: "unsure_name", player: { file: index, player: i } });
      if (player.number === null) return;
      // "0" and "00" are different numbers, so the number is compared exactly as printed.
      const refs = byNumber.get(player.number) ?? [];
      refs.push({ file: index, player: i });
      byNumber.set(player.number, refs);
    });
    for (const [number, players] of byNumber) if (players.length > 1) problems.push({ code: "duplicate_number", number, players });
  }
  return problems;
}

function notOnRoster(files: readonly ReadFile[]): Problem[] {
  const roster = files.filter((file) => file.answer.kinds.includes("roster")).flatMap((file) => file.answer.players);
  // Without a roster in the upload there's nothing to check against.
  if (roster.length === 0) return [];
  const problems: Problem[] = [];
  for (const { index, answer } of files) {
    answer.stats.forEach((table, t) =>
      table.rows.forEach((row, r) => {
        const found = roster.some((player) => statRowIsPlayer(row, player));
        const ref: StatRowRef = { file: index, table: t, row: r };
        if (!found) problems.push({ code: "not_on_roster", row: ref });
      }),
    );
  }
  return problems;
}

function teamProblems(files: readonly ReadFile[]): Problem[] {
  const known = files.filter((file) => file.answer.team.school !== null || file.answer.team.sport !== null);
  if (known.length < 2) return [];
  // The team the upload is about: the first roster's, or the first file's that names one.
  const anchor = known.find((file) => file.answer.kinds.includes("roster")) ?? known[0];
  const { school, sport } = anchor.answer.team;
  const problems: Problem[] = [];

  // Another team: a different school, or a different sport (a page that never prints its school can still say its sport).
  const differs = (file: ReadFile) => {
    const team = file.answer.team;
    if (school !== null && team.school !== null && !sameSchool(school, team.school)) return true;
    return sport !== null && team.sport !== null && !sameSport(sport, team.sport);
  };
  const others = known.filter((file) => file !== anchor && differs(file));
  if (others.length > 0) problems.push({ code: "different_team", files: others.map((file) => file.index) });

  // JV and varsity: files that name the same school as the anchor, with a level.
  if (school !== null) {
    const sameTeam = known.filter((file) => file === anchor || (file.answer.team.school !== null && !differs(file)));
    const levelled = sameTeam.filter((file) => file.answer.team.level !== null);
    if (new Set(levelled.map((file) => file.answer.team.level)).size > 1) problems.push({ code: "level_mismatch", files: levelled.map((file) => file.index) });
  }
  return problems;
}
