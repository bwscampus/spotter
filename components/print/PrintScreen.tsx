"use client";

import { useLayoutEffect, useRef, useState } from "react";
import { Button } from "@/components/ds/Button";
import { ChoicePill } from "@/components/ds/ChoicePill";
import { MotionRoot } from "@/components/ds/MotionRoot";
import { Switch } from "@/components/ds/Switch";
import { track } from "@/lib/analytics/track";
import { layoutsFor } from "@/lib/live/layouts";
import { PAPER, type PaperSize, type PrintGame, type PrintKind } from "@/lib/print/sheets";
import { pageSize, PrintSheets } from "./PrintSheets";

// =============================================================================
// The print screen (SPEC, Print and Sharing; Jed, Dec 6): the board or the
// partner sheet, 11x17 or 8.5x11 for the board, and Print, which opens the
// browser's print window. The pages show below at a size that fits the
// window; the print window gets them at full size and nothing else
// (app/globals.css, "Printing").
// =============================================================================

/** CSS pixels per inch: what the browser lays an inch out as. */
const PX_PER_IN = 96;

export type PrintStart = { kind?: PrintKind; size?: PaperSize };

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
  // "My board" is the layout they picked for this sport; without one there's only the classic board (Jed, Dec 6).
  const mine = game.layout ? (layoutsFor(game.sport, Boolean(game.template)).find((option) => option.key === game.layout)?.name ?? null) : null;
  const [kind, setKind] = useState<PrintKind>(start.kind === "mine" && !mine ? "classic" : (start.kind ?? (mine ? "mine" : "classic")));
  const [size, setSize] = useState<PaperSize>(start.size ?? "tabloid");
  const [footer, setFooter] = useState(true);
  const paper = pageSize(kind, size);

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
    track("board_printed", kind === "partner" ? { kind, footer } : { kind, size, footer });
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
              {mine ? (
                <ChoicePill size="small" selected={kind === "mine"} onClick={() => setKind("mine")}>
                  My board ({mine})
                </ChoicePill>
              ) : null}
              <ChoicePill size="small" selected={kind === "classic"} onClick={() => setKind("classic")}>
                Classic board
              </ChoicePill>
              <ChoicePill size="small" selected={kind === "partner"} onClick={() => setKind("partner")}>
                Partner sheet
              </ChoicePill>
            </div>
          </fieldset>
          {kind !== "partner" ? (
            <fieldset>
              <legend className="text-slate">Paper</legend>
              <div className="mt-3 flex flex-wrap gap-2">
                {(["tabloid", "letter"] as const).map((option) => (
                  <ChoicePill key={option} size="small" selected={size === option} onClick={() => setSize(option)}>
                    {PAPER[option].label}
                  </ChoicePill>
                ))}
              </div>
            </fieldset>
          ) : null}
          {footerOptional ? <Switch label="Leave off the footer line" checked={!footer} onChange={(off) => setFooter(!off)} /> : null}
          <Button onClick={print} className="ml-auto">
            Print
          </Button>
        </div>
        <p className="mt-4 max-w-[44rem] text-slate" aria-live="polite">
          {kind === "partner"
            ? "One 8.5 x 11 page: both rosters and your pinned storylines, to hand your partner in the booth."
            : kind === "mine"
              ? `Your board as it looks before the game starts${game.sport === "football" ? ", one sheet for each team with the ball" : ""}.${size === "tabloid" ? " Your printer needs to take 11 x 17 paper." : ""}`
              : size === "tabloid"
                ? game.sport === "football"
                  ? "Two 11 x 17 sheets, each with the offense and the defense it faces. Your printer needs to take 11 x 17 paper."
                  : "Both teams on one 11 x 17 sheet. Your printer needs to take 11 x 17 paper."
                : game.sport === "football"
                  ? "Four 8.5 x 11 pages: each team's offense, then its defense."
                  : "One team per 8.5 x 11 page."}
        </p>

        <div ref={column} className="mt-block">
          <div data-print-pages className="flex flex-col items-start gap-8" style={{ zoom }}>
            <PrintSheets game={game} kind={kind} size={size} footer={footer} />
          </div>
        </div>
      </main>
    </MotionRoot>
  );
}
