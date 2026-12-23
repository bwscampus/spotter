"use client";

import { useLayoutEffect, useRef, useState } from "react";
import { Button } from "@/components/ds/Button";
import { ChoicePill } from "@/components/ds/ChoicePill";
import { MotionRoot } from "@/components/ds/MotionRoot";
import { Switch } from "@/components/ds/Switch";
import { track } from "@/lib/analytics/track";
import { hasPrepBoard } from "@/lib/live/prep/sections";
import { mineFor, viewOf } from "@/lib/live/layouts";
import type { PrintGame, PrintKind } from "@/lib/print/sheets";
import { pageSize, PrintSheets } from "./PrintSheets";

// =============================================================================
// The print screen (SPEC, Print and Sharing; Jed, Dec 22): the board or the
// partner sheet, both on Letter, and Print, which opens the browser's print
// window. The pages show below at a size that fits the
// window; the print window gets them at full size and nothing else
// (app/globals.css, "Printing").
// =============================================================================

/** CSS pixels per inch: what the browser lays an inch out as. */
const PX_PER_IN = 96;

export type PrintStart = { kind?: PrintKind };

export function PrintScreen({
  game,
  start = {},
  onPrint,
  footerOptional = false,
}: {
  game: PrintGame;
  start?: PrintStart;
  onPrint?: () => void;
  /** Pro and free-forever accounts may leave StatCast's line off (SPEC: "which Pro can remove"; lib/plans.ts). */
  footerOptional?: boolean;
}) {
  const mine = mineFor(game.layout, game.boards)?.name;
  const board = mine ?? (hasPrepBoard(game.sport) ? { boxes: "Boxes", rows: "Rows" }[viewOf(game.layout) ?? "boxes"] : "Number rows");
  const [kind, setKind] = useState<PrintKind>(start.kind ?? "mine");
  const [footer, setFooter] = useState(true);
  const paper = pageSize(kind);

  // The preview's scale: the pages' width brought down to the column's.
  const column = useRef<HTMLDivElement>(null);
  const [zoom, setZoom] = useState(0.5);
  useLayoutEffect(() => {
    const box = column.current;
    if (!box) return;
    const measure = () => setZoom(Math.min(1, box.clientWidth / (paper.width * PX_PER_IN)));
    measure();
    const watch = new ResizeObserver(measure);
    watch.observe(box);
    return () => watch.disconnect();
  }, [paper.width]);

  const print = () => {
    onPrint?.();
    track("board_printed", { kind, footer });
    window.print();
  };

  return (
    <MotionRoot>
      <style>{`@page { size: ${paper.width}in ${paper.height}in; margin: 0; }`}</style>
      <main className="mx-auto w-full max-w-[1120px] flex-1 px-gutter pt-block pb-block">
        <h1 className="text-hero font-light text-balance">Print</h1>
        <p className="mt-2 text-lead">{game.matchup}</p>
        <p className="text-slate">{game.when}</p>

        <div className="mt-section flex flex-wrap items-end gap-x-14 gap-y-8">
          <fieldset>
            <legend className="text-slate">What to print</legend>
            <div className="mt-3 flex flex-wrap gap-2">
              <ChoicePill size="small" selected={kind === "mine"} onClick={() => setKind("mine")}>
                My board ({board})
              </ChoicePill>
              <ChoicePill size="small" selected={kind === "partner"} onClick={() => setKind("partner")}>
                Partner sheet
              </ChoicePill>
            </div>
          </fieldset>
          {footerOptional ? <Switch label="Leave off the footer line" checked={!footer} onChange={(off) => setFooter(!off)} /> : null}
          <Button onClick={print} className="ml-auto">
            Print
          </Button>
        </div>
        <p className="mt-4 max-w-[44rem] text-slate" aria-live="polite">
          {kind === "partner"
            ? "One 8.5 x 11 page: both rosters and your pinned storylines, to hand your partner in the booth."
            : mine
              ? `Your own board on 8.5 x 11, as it looks before the game starts${game.sport === "football" ? ", one page for each team with the ball" : ""}.`
              : "One 8.5 x 11 page for each team, sideways: your storylines, the matchup, and every player's stats, in the order you left them."}
        </p>

        <div ref={column} className="mt-block">
          <div data-print-pages className="flex flex-col items-start gap-8" style={{ zoom }}>
            <PrintSheets game={game} kind={kind} footer={footer} />
          </div>
        </div>
      </main>
    </MotionRoot>
  );
}
