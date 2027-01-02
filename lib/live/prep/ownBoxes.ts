import type { LiveTeam } from "@/lib/live/board";
import { noteWords } from "@/lib/yourBoard/contents";
import { infoFor } from "@/lib/yourBoard/info";
import type { Compared } from "./compare";
import type { Info } from "./info";
import type { Unit } from "./sections";

// =============================================================================
// The team's own boxes on the built-in board (Jed, Dec 30: "consider the extra
// team info and how that factors into everything"): team stats, notes, the
// coach and the staff, as its files had them (0062). Before, only an uploaded
// board showed them. They fill the spots a section leaves (place.ts) and go on
// the printed page, without what the team's header or the matchup says
// already. The score by quarter has a table of its own (compare.ts). Pure.
// =============================================================================

/** TUNING, in letters: a line longer than this can't be read whole in a spot; a box leads with one of its short ones. */
const LONG_LINE = 110;
const SHORT_LINE = 60;
/** A label and this many numbers go across a spot. */
const MAX_NUMBERS = 5;

/** `paper`: a printed page shrinks to hold everything, so nothing is too long for it. */
export function ownBoxes(team: LiveTeam, sport: string, unit: Unit | null, { rows: said, added }: Compared, paper = false): Info[] {
  const shown = new Set([...said, ...added].map((row) => `${row.label.toLowerCase()}|${row[team.side]}`));
  const inHeader = new Set([team.record, team.streak, team.numbers.find((n) => n.label === "League")?.value].filter(Boolean));
  const again = (label: string, value: string) =>
    shown.has(`${label.toLowerCase()}|${value}`) || (inHeader.has(value) && /\b(record|overall|league|conference|streak)\b/i.test(label));
  // Only what the files said: nothing worked out from the schedule, which has tiles of its own (info.ts).
  const filed = { ...team, numbers: [], streak: null, results: [], leaders: [] };
  // On screen, what's known about the coach waits for their name to be said (Jed, Jan 2): their card has it (Coach.tsx).
  const kinds: Parameters<typeof infoFor>[1] = ["stats", "notes", ...(paper ? (["coach"] as const) : []), "staff", "other"];
  return infoFor(filed, kinds, sport, unit, new Set(team.coach ? ["coach"] : []))
    .map((box): Info => {
      const lines = box.lines.map(noteWords).filter((line) => paper || line.length <= LONG_LINE);
      const table = box.table && (paper || box.table.rows[0].length - 1 <= MAX_NUMBERS) ? box.table : null;
      return {
        key: `own:${box.key}`,
        title: box.title,
        rows: box.pairs.filter(([label, value]) => !again(label, value)),
        lines: [...lines.filter((l) => l.length <= SHORT_LINE), ...lines.filter((l) => l.length > SHORT_LINE)],
        table,
      };
    })
    .filter((box) => box.rows.length > 0 || box.table || box.lines!.some((line) => paper || line.length <= SHORT_LINE));
}
