import type { LiveTeam } from "@/lib/live/board";
import { readSeason } from "./stats";

// =============================================================================
// Who starts, when nobody was marked (Jed, Dec 29: the board "can't pick
// statistically significant players"). A basketball stats sheet says it: the
// five with the most starts, then the most minutes, then the most points. One
// starter marked by hand and none of this applies. Pure.
// =============================================================================

const FIVE = 5;

/** The team with its five starters marked, from its stats; as it was when any are marked or fewer than five have numbers. */
export function withStarters(team: LiveTeam, sport: string): LiveTeam {
  if (sport !== "basketball" || team.players.some((p) => p.starter)) return team;
  const ranked = team.players
    .map(({ id, season }) => {
      const lines = readSeason(season);
      const number = (...labels: string[]) => {
        // Their stats can be split over several tables: the first line that has the number.
        for (const label of labels) for (const { cells } of lines) if (cells.has(label)) return Number(cells.get(label)!.replace(/[^\d.]/g, "")) || 0;
        return 0;
      };
      return { id, by: [number("GS", "STARTS"), number("MIN", "MPG", "MINUTES", "MIN/G"), number("PTS", "PPG", "POINTS", "PTS/G")] };
    })
    .filter(({ by }) => by.some((n) => n > 0))
    .sort((a, b) => b.by[0] - a.by[0] || b.by[1] - a.by[1] || b.by[2] - a.by[2]);
  if (ranked.length < FIVE) return team;
  const five = new Set(ranked.slice(0, FIVE).map(({ id }) => id));
  return { ...team, players: team.players.map((p) => (five.has(p.id) ? { ...p, starter: true } : p)) };
}
