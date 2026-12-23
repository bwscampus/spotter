"use client";

import { createContext, use, useLayoutEffect, useRef, type ReactNode } from "react";
import { PRINT_FOOTER, type PrintGame } from "@/lib/print/sheets";

// One printed page at its real size in inches, with the game's line on top and
// StatCast's at the foot. A page that holds more than fits shrinks its type, a
// quarter point at a time (and starts big, so a short roster fills the page).

/**
 * Paper colors, fixed: a printout never follows the screen's theme (Night booth), so these
 * stay hex rather than the --sc-* tokens (docs/DECISIONS.md, Dec 6).
 */
export const INK = "#15191f";
export const SLATE = "#5a6370";
export const RULE = "#cfd4db";

const MIN_PT = 5.5;

/** Shrinks a page's type until its content fits its box, from `max` points down to `min`. The size it settles on is left in data-fit-pt. */
export function fitType(box: HTMLElement, max: number, min = MIN_PT) {
  let pt = max;
  box.style.fontSize = `${pt}pt`;
  while ((box.scrollHeight > box.clientHeight + 1 || box.scrollWidth > box.clientWidth + 1) && pt > min) {
    pt -= 0.25;
    box.style.fontSize = `${pt}pt`;
  }
  box.dataset.fitPt = String(pt);
}

export function Sheet({
  width,
  height,
  max,
  min = MIN_PT,
  fitKey,
  top,
  children,
}: {
  width: number;
  height: number;
  max: number;
  min?: number;
  fitKey: unknown;
  top: ReactNode;
  children: ReactNode;
}) {
  const content = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const box = content.current;
    if (!box) return;
    fitType(box, max, min);
    // The fonts may land after the first measure, and the names' own (Barlow Condensed) after `ready` too.
    let live = true;
    const refit = () => live && fitType(box, max, min);
    void document.fonts?.ready.then(refit);
    document.fonts?.addEventListener("loadingdone", refit);
    return () => {
      live = false;
      document.fonts?.removeEventListener("loadingdone", refit);
    };
  }, [max, min, fitKey]);
  return (
    <section
      data-sheet
      className="relative flex shrink-0 flex-col overflow-hidden bg-white [print-color-adjust:exact] [-webkit-print-color-adjust:exact]"
      style={{ width: `${width}in`, height: `${height}in`, padding: "0.4in 0.4in 0.3in", color: INK }}
    >
      <div className="flex items-baseline justify-between gap-6 pb-[0.12in] text-[9pt]" style={{ color: SLATE }}>
        {top}
      </div>
      <div ref={content} data-sheet-content className="min-h-0 flex-1 overflow-hidden leading-[1.25]">
        {children}
      </div>
      <p className="pt-[0.1in] text-right text-[7.5pt]" style={{ color: SLATE }}>
        <Footer />
      </p>
    </section>
  );
}

export function GameLine({ game }: { game: PrintGame }) {
  return (
    <>
      <span className="font-semibold" style={{ color: INK }}>
        {game.matchup}
      </span>
      <span>{game.when}</span>
    </>
  );
}

/** Whether the pages carry StatCast's line: Pro and free-forever accounts may leave it off (SPEC; lib/plans.ts). */
export const FooterShown = createContext(true);

/** The footer line, or its empty room: the pages keep the same size either way, so nothing refits. */
export function Footer() {
  return use(FooterShown) ? PRINT_FOOTER : null;
}
