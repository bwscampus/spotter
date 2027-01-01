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

const STEP = 0.25;

/**
 * The page is laid out this many times its size and brought back down whole. Chrome rounds where a line of type sits to
 * a whole pixel, which at 5 points is enough to put a table's own line through its numbers.
 */
export const LAID_OUT = 4;

/**
 * Finds the biggest type its content fits its box at, from `max` points down to `min` in quarter points, and leaves it
 * in data-fit-pt. Halving, not stepping: each try lays the whole page out again, and 110 players took dozens of them.
 */
export function fitType(box: HTMLElement, max: number, min = MIN_PT) {
  const fits = (pt: number) => {
    box.style.fontSize = `${pt}pt`;
    return box.scrollHeight <= box.clientHeight + 1 && box.scrollWidth <= box.clientWidth + 1;
  };
  // The size found last time, still right: two tries (a font landing asks again).
  const last = Number(box.dataset.fitPt);
  if (last && last <= max && last >= min && (last === max || !fits(Math.min(max, last + STEP))) && fits(last)) return;
  let [low, high] = [0, Math.floor((max - min) / STEP)];
  // `low` steps under the most is the size: the fewest that fit, or the smallest type there is.
  while (low < high) {
    const middle = (low + high) >> 1;
    if (fits(max - middle * STEP)) high = middle;
    else low = middle + 1;
  }
  const pt = max - low * STEP;
  box.style.fontSize = `${pt}pt`;
  box.dataset.fitPt = String(pt);
}

/**
 * Pins every block of the page's columns where the columns put it. Safari prints CSS columns as one, so a page fitted
 * in two ran its last players off the bottom of the paper. `data-columns` on the box names its blocks (a selector).
 * Everything is a share of the box, so the page's zoom doesn't matter.
 */
function holdColumns(page: HTMLElement) {
  for (const box of page.querySelectorAll<HTMLElement>("[data-columns]")) {
    const edge = box.getBoundingClientRect();
    if (!edge.width || !edge.height) continue;
    const blocks = [...box.querySelectorAll<HTMLElement>(box.dataset.columns!)].map((block) => ({ block, at: whereItIs(block) }));
    const { width, height } = getComputedStyle(box);
    box.style.cssText += `; position: relative; columns: auto; box-sizing: border-box; width: ${width}; height: ${height}`;
    for (const { block, at } of blocks)
      block.style.cssText += `; position: absolute; box-sizing: border-box; margin: 0; left: ${((at.left - edge.left) / edge.width) * 100}%; top: ${((at.top - edge.top) / edge.height) * 100}%; width: ${(at.width / edge.width) * 100}%; height: ${(at.height / edge.height) * 100}%`;
  }
}

/** Where a block is. One pushed to the next column can count an empty piece of the column it left: only the piece it's in matters. */
function whereItIs(block: HTMLElement): DOMRect {
  return [...block.getClientRects()].reduce((most, piece) => (piece.height > most.height ? piece : most), new DOMRect());
}

/** Lets the columns flow again, to be measured again. */
function freeColumns(page: HTMLElement) {
  const held = ["position", "columns", "box-sizing", "margin", "left", "top", "width", "height"];
  for (const box of page.querySelectorAll<HTMLElement>("[data-columns]"))
    for (const el of [box, ...box.querySelectorAll<HTMLElement>(box.dataset.columns!)]) for (const name of held) el.style.removeProperty(name);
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
    const fit = () => {
      freeColumns(box);
      fitType(box, max, min);
      holdColumns(box);
    };
    fit();
    // The fonts may land after the first measure, and the names' own (Barlow Condensed) after `ready` too.
    let live = true;
    const refit = () => {
      if (live) fit();
    };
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
      // Its size never depends on what's in it, and the print window never cuts it across two sheets of paper.
      className="relative flex shrink-0 flex-col overflow-hidden bg-white [break-inside:avoid] [contain:size_layout_paint] [print-color-adjust:exact] [-webkit-print-color-adjust:exact]"
      style={{ width: `${width}in`, height: `${height}in`, padding: "0.4in 0.4in 0.3in", color: INK }}
    >
      <div className="flex items-baseline justify-between gap-6 pb-[0.12in] text-[9pt]" style={{ color: SLATE }}>
        {top}
      </div>
      <div className="relative min-h-0 flex-1">
        <div
          ref={content}
          data-sheet-content
          className="absolute top-0 left-0 origin-top-left overflow-hidden leading-[1.25]"
          style={{ width: `${LAID_OUT * 100}%`, height: `${LAID_OUT * 100}%`, zoom: LAID_OUT, transform: `scale(${1 / LAID_OUT})` }}
        >
          {children}
        </div>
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
