import { HARBOR_PREP, MESA_VERDE, VALLEY_RIDGE } from "./samples";

// =============================================================================
// The six board templates, as the small pictures on the home page draw them
// (design: W-Home, "Pick a pro board layout"). These are sketches of the
// layouts in lib/board/layout.ts, not the layouts themselves.
// =============================================================================

export interface TemplateGroup {
  name: string;
  /** The team's colour (data, not a design token). */
  color: string;
  /** How many player tiles, and how many of them are starters (filled). */
  tiles: number;
  starters: number;
  /** Columns inside the group. */
  cols: number;
  /** Where the group sits in the picture's grid: a CSS grid-column value. */
  place: string;
  /** Tile height in px. */
  height: number;
}

export interface TemplateSketch {
  id: string;
  label: string;
  title: string;
  body: string;
  cols: number;
  groups: TemplateGroup[];
}

const group = (name: string, color: string, tiles: number, starters: number, cols: number, place: string, height = 34): TemplateGroup => ({
  name,
  color,
  tiles,
  starters,
  cols,
  place,
  height,
});

export const TEMPLATE_SKETCHES: readonly TemplateSketch[] = [
  {
    id: "F1",
    label: "F1 Position boxes",
    title: "F1 · Position boxes (football default)",
    body: "Grouped by position with team-color header bands, starters filled and backups outlined. The layout most announcers build by hand.",
    cols: 6,
    groups: [
      group("QUARTERBACKS", VALLEY_RIDGE, 2, 1, 1, "span 2"),
      group("RUNNING BACKS", VALLEY_RIDGE, 3, 1, 1, "span 2"),
      group("TIGHT ENDS", VALLEY_RIDGE, 2, 1, 1, "span 2"),
      group("RECEIVERS", VALLEY_RIDGE, 4, 3, 2, "span 3"),
      group("OFFENSIVE LINE", VALLEY_RIDGE, 5, 5, 2, "span 3"),
    ],
  },
  {
    id: "F2",
    label: "F2 Formation",
    title: "F2 · Formation",
    body: "Tiles sit where the players line up, offense facing the defense.",
    cols: 7,
    groups: [
      group("WR", VALLEY_RIDGE, 1, 1, 1, "1 / span 1"),
      group("OFFENSIVE LINE", VALLEY_RIDGE, 5, 5, 5, "2 / span 5"),
      group("WR", VALLEY_RIDGE, 1, 1, 1, "7 / span 1"),
      group("QB", VALLEY_RIDGE, 1, 1, 1, "4 / span 1"),
      group("RB", VALLEY_RIDGE, 1, 1, 1, "4 / span 1"),
    ],
  },
  {
    id: "F3",
    label: "F3 Number order",
    title: "F3 · Number order",
    body: "Every player sorted by jersey number, both teams side by side.",
    cols: 2,
    groups: [group("VALLEY RIDGE", VALLEY_RIDGE, 12, 8, 3, "span 1", 26), group("HARBOR PREP", HARBOR_PREP, 12, 8, 3, "span 1", 26)],
  },
  {
    id: "B1",
    label: "B1 Number lookup",
    title: "B1 · Number lookup (basketball default)",
    body: "The whole roster by number, big blocks, both teams.",
    cols: 2,
    groups: [group("MESA VERDE", MESA_VERDE, 12, 5, 3, "span 1", 30), group("VALLEY RIDGE", VALLEY_RIDGE, 12, 5, 3, "span 1", 30)],
  },
  {
    id: "B2",
    label: "B2 Starters first",
    title: "B2 · Starters first",
    body: "The five on the floor get the big tiles. The bench sits below.",
    cols: 1,
    groups: [group("STARTERS", MESA_VERDE, 5, 5, 5, "span 1", 64), group("BENCH", MESA_VERDE, 10, 0, 5, "span 1", 28)],
  },
  {
    id: "B3",
    label: "B3 Compact grid",
    title: "B3 · Compact grid",
    body: "Both teams on one tight grid for small laptop screens.",
    cols: 2,
    groups: [group("MESA VERDE", MESA_VERDE, 15, 5, 5, "span 1", 22), group("VALLEY RIDGE", VALLEY_RIDGE, 15, 5, 5, "span 1", 22)],
  },
];
