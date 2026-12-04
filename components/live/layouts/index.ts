import type { ComponentType } from "react";
import type { LayoutId } from "@/lib/live/layouts";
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
