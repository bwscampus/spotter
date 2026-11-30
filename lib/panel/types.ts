import type { ScheduleGame } from "@/lib/schedule/types";

/**
 * One side as the panel draws it: the snapshot's GameTeam fits as it is, so
 * the composition root hands it straight over and the panel never imports the
 * snapshot (which is the engine's business).
 */
export interface PanelTeam {
  name: string;
  /** "#rrggbb", or none: the side's default band, as its slab has. */
  color?: string | null;
  schedule?: readonly ScheduleGame[];
}
