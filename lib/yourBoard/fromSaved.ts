import type { BoardTemplate } from "@/lib/live/template";
import { cleanFacts, PART, type BoardFacts, type Part } from "./compose";

// =============================================================================
// A board saved before the new layouts (lib/live/template.ts), in the words the
// new ones are made from, so it can be edited without its photo (Jed, Dec 29: "i
// just want the screen where you can leave comments on the current board"). It
// says less, and what it doesn't say takes the usual.
// =============================================================================

const EVERYONE: Record<string, [string | null, Part["unit"], string[]][]> = {
  football: [
    ["Offense", "offense", ["QB", "RB", "FB", "WR", "TE", "OL", "K", "P", "LS"]],
    ["Defense", "defense", ["DL", "LB", "DB"]],
  ],
};

/** What an older board says about itself, in the words the new ones use. */
export function templateFacts(t: BoardTemplate): BoardFacts | null {
  const { sheet } = t;
  const rows = sheet?.rows === true;
  const cells = new Set(sheet?.cells.map((cell) => cell.kind) ?? ["position", "grade"]);
  const blanks = sheet?.blanks ?? [];
  return cleanFacts({
    sport: t.sport,
    teams: "beside",
    shared: sheet?.stories === "bottom" ? [{ at: "bottom", has: ["storylines"] }] : [],
    bar: ["record", "coach"],
    parts: (EVERYONE[t.sport] ?? [[null, null, ["ALL"]]]).map(([title, unit, who]) => ({
      ...PART,
      unit,
      title,
      who,
      shown: 40,
      across: rows ? 1 : t.columns,
      byNumber: t.order === "number",
      stats: [...t.stats, ...blanks],
    })),
    player: {
      shape: rows ? "row" : "box",
      form: rows ? "columns" : "strip",
      at: rows ? "beside" : "under",
      bio: (
        [
          ["position", "position"],
          ["grade", "year"],
          ["height", "height"],
          ["weight", "weight"],
        ] as const
      ).flatMap(([cell, bio]) => (cells.has(cell) ? [bio] : [])),
      notes: rows ? (cells.has("notes") ? 2 : 0) : { none: 0, small: 2, large: 4 }[t.notes],
      blanks,
    },
    look: {
      number: rows ? "cell" : sheet?.fill ? "block" : "box",
      name: t.type === "condensed" ? "condensed" : t.type === "bold" ? "wide" : "plain",
      caps: !rows,
      lines: t.lines,
      corners: t.corners,
      joined: rows,
    },
  });
}
