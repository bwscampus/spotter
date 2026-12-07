import type { ComponentType } from "react";
import { layoutId, MINE, type LayoutId, type LayoutKey } from "@/lib/live/layouts";
import type { BoardTemplate } from "@/lib/live/template";
import { TemplateBoard } from "./TemplateBoard";
import type { BoardProps } from "../parts";
import { BaseballLineup } from "./BaseballLineup";
import { BoxBoard } from "./BoxBoard";
import { CardGrid } from "./CardGrid";
import { arrangeFormation, FootballFormation } from "./FootballFormation";
import { FootballRows } from "./FootballRows";
import { FootballUnits } from "./FootballUnits";
import { HockeyLines } from "./HockeyLines";
import { NumberRows } from "./NumberRows";
import { arrangeCourt, VolleyballCourt } from "./VolleyballCourt";

// Every live board by id (lib/live/layouts.ts), with the `arrange` of those
// that make room for an open tile by more than CSS (boardWriter.ts).

export type BoardEntry = { Board: ComponentType<BoardProps>; arrange?: (root: HTMLElement) => void };

export const BOARDS: Record<LayoutId, BoardEntry> = {
  "basketball-a": { Board: BoxBoard },
  "basketball-b": { Board: CardGrid },
  "basketball-c": { Board: NumberRows },
  "football-a": { Board: FootballUnits },
  "football-b": { Board: FootballFormation, arrange: arrangeFormation },
  "football-c": { Board: FootballRows },
  "volleyball-a": { Board: VolleyballCourt, arrange: arrangeCourt },
  "baseball-a": { Board: BaseballLineup },
  "hockey-a": { Board: HockeyLines },
  "rows-a": { Board: NumberRows },
};

const templateEntries = new WeakMap<BoardTemplate, BoardEntry>();
const paperEntries = new WeakMap<BoardTemplate, BoardEntry>();

/**
 * The board a sport's key draws: your own board (Jed, Dec 6) when the key is
 * "mine" and you have one for the sport, else the catalog's. The same entry
 * for the same template, so a re-render never draws a new board.
 */
export function boardFor(sport: string, key: LayoutKey, template: BoardTemplate | null, { paper = false }: { paper?: boolean } = {}): BoardEntry {
  if (key !== MINE || !template || template.sport !== sport) return BOARDS[layoutId(sport, key === MINE ? "a" : key)];
  const cache = paper ? paperEntries : templateEntries;
  let entry = cache.get(template);
  if (!entry) {
    const Mine = (props: BoardProps) => <TemplateBoard {...props} template={template} paper={paper} />;
    Mine.displayName = "YourBoard";
    entry = { Board: Mine };
    cache.set(template, entry);
  }
  return entry;
}
