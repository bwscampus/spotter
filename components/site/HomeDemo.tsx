"use client";

import { useEffect, useRef } from "react";
import { HOME_DEMO_NAMES, HOME_DEMO_SLIDES, HOME_DEMO_SLIDE_MS } from "@/lib/site/links";
import { DemoBoard } from "./DemoBoard";
import { useDemoBoard } from "./useDemoBoard";

// =============================================================================
// The home page's "TRY IT" board (design: W-Home). Until the visitor touches
// it, one more box opens every few seconds so the page shows what the board
// does. That stops for good at the first tap, key press or word, and never
// starts for someone who asked their computer for less motion. The boxes
// themselves still never slide or fade.
// =============================================================================

const CHIP =
  "inline-flex min-h-11 cursor-pointer items-center border border-sb-paper bg-transparent px-3 font-sb-mono text-sm font-medium text-sb-paper " +
  "transition-[background-color,color] duration-150 ease-out hover:bg-sb-paper hover:text-sb-ink";

export function HomeDemo() {
  const { boardRef, ...demo } = useDemoBoard();
  const touched = useRef(false);
  const { showOnly } = demo;

  useEffect(() => {
    // A tap made while the page was still loading is handled before this runs (React replays it), so the
    // first slide only goes up if the visitor hasn't already opened a box of their own.
    if (!touched.current) showOnly(HOME_DEMO_SLIDES.slice(0, 1));
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;
    let step = 0;
    const timer = setInterval(() => {
      if (touched.current) return;
      step = (step + 1) % HOME_DEMO_SLIDES.length;
      showOnly(HOME_DEMO_SLIDES.slice(Math.max(0, step - 2), step + 1));
    }, HOME_DEMO_SLIDE_MS);
    return () => clearInterval(timer);
  }, [showOnly]);

  /** The visitor took over: whatever the slideshow had open is cleared by their first box. */
  const takeOver = () => {
    if (touched.current) return;
    touched.current = true;
    showOnly([]);
  };

  return (
    <div id="demo" className="mt-[clamp(36px,4vw,56px)] border-2 border-sb-ink bg-white">
      <div className="flex flex-wrap items-start justify-between gap-4 bg-sb-ink px-3.5 py-3 text-sb-paper">
        <div className="flex min-w-0 flex-col gap-2">
          <div className="flex flex-wrap items-center gap-x-3.5 gap-y-2.5 font-sb-cond text-[15px] leading-none font-bold tracking-[.08em]">
            <span>TRY IT</span>
            <button
              type="button"
              aria-pressed={demo.listening}
              onClick={() => {
                takeOver();
                demo.toggleListening();
              }}
              className="inline-flex min-h-11 cursor-pointer items-center gap-2 border-0 bg-sb-stamp px-3.5 font-sb-sans text-[15px] font-semibold tracking-normal text-white transition-[background-color] duration-150 ease-out hover:bg-sb-stamp-dark"
            >
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
                <rect x="9" y="3" width="6" height="11" rx="3" />
                <path d="M5 11a7 7 0 0 0 14 0M12 18v3" />
              </svg>
              {demo.listening ? "Listening…" : "Say a name"}
            </button>
            <span className="font-sb-mono text-[13px] font-normal tracking-normal">or tap:</span>
            {HOME_DEMO_NAMES.map((name) => (
              <button
                key={name.key}
                type="button"
                className={CHIP}
                onClick={() => {
                  takeOver();
                  demo.open(name.key);
                }}
              >
                {name.name}
              </button>
            ))}
          </div>
          <span className="font-sb-mono text-[13px] leading-[1.4] text-sb-rule-2">Uses your browser&apos;s speech recognition. Or tap a name.</span>
        </div>
        <span role="status" className="font-sb-mono text-[13px]">
          {demo.message}
        </span>
      </div>
      {/* The board is built for a laptop. On a phone it keeps its width and scrolls sideways. */}
      <div className="overflow-x-auto" tabIndex={0} role="region" aria-label="The demo board. Scroll sideways on a small screen.">
        <div className="h-[50em] min-w-[1100px] text-[clamp(13px,1.03vw,15px)]" onPointerDownCapture={takeOver} onKeyDownCapture={takeOver}>
          <DemoBoard boardRef={boardRef} demo={demo} />
        </div>
      </div>
    </div>
  );
}
