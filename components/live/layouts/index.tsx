import type { ComponentType } from "react";
import { mineFor, type LayoutKey } from "@/lib/live/layouts";
import { hasPrepBoard } from "@/lib/live/prep/sections";
import { isBoardLayout, type SavedBoard } from "@/lib/live/template";
import type { BoardProps } from "../parts";
import { arrangePrep } from "../prep/arrange";
import { PrepBoard } from "../prep/PrepBoard";
import { arrangeYours } from "../yours/arrange";
import { YourBoard } from "../yours/YourBoard";
import { NumberRows } from "./NumberRows";
import { TemplateBoard } from "./TemplateBoard";

// The board a game draws (lib/live/layouts.ts), with the `arrange` of one that
// makes room for an open tile by more than CSS (boardWriter.ts).

export type BoardEntry = { Board: ComponentType<BoardProps>; arrange?: (root: HTMLElement) => void };

const ROWS: BoardEntry = { Board: NumberRows };
const prepEntries = new Map<string, BoardEntry>();
const templateEntries = new WeakMap<SavedBoard["template"], BoardEntry>();
const paperEntries = new WeakMap<SavedBoard["template"], BoardEntry>();

/** A sport's built-in board: the same entry every time, so a view switch or a re-render never draws a new board. */
export function builtInBoard(sport: string): BoardEntry {
  if (!hasPrepBoard(sport)) return ROWS;
  let entry = prepEntries.get(sport);
  if (!entry) {
    const Prep = (props: BoardProps) => <PrepBoard {...props} sport={sport} />;
    Prep.displayName = "BuiltInBoard";
    entry = { Board: Prep, arrange: arrangePrep };
    prepEntries.set(sport, entry);
  }
  return entry;
}

/** The board a key draws: your own (Jed, Dec 7) when the key is one of yours for the sport, else the built-in one. */
export function boardFor(sport: string, key: LayoutKey, boards: readonly SavedBoard[], { paper = false }: { paper?: boolean } = {}): BoardEntry {
  const template = mineFor(key, boards)?.template;
  if (!template || template.sport !== sport) return builtInBoard(sport);
  const cache = paper ? paperEntries : templateEntries;
  let entry = cache.get(template);
  if (!entry) {
    const Mine: ComponentType<BoardProps> = isBoardLayout(template)
      ? (props: BoardProps) => <YourBoard {...props} layout={template} />
      : (props: BoardProps) => <TemplateBoard {...props} template={template} paper={paper} />;
    Mine.displayName = "YourBoard";
    entry = isBoardLayout(template) ? { Board: Mine, arrange: arrangeYours } : { Board: Mine };
    cache.set(template, entry);
  }
  return entry;
}
