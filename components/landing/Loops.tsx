"use client";

import { useRef, useSyncExternalStore } from "react";
import { StoryBoard } from "@/components/live/prep/StoryBoards";
import { storiesOn } from "@/lib/storylines/types";
import { PRACTICE_BOARD, PRACTICE_RAIL } from "@/lib/practice/liveTeams";
import { cn } from "@/lib/utils";
import { BoardCanvas } from "./BoardCanvas";
import { PracticeBoard } from "./PracticeBoard";
import { useReducedMotion, useRunning } from "./useRunning";

// The landing page's pictures below the hero. How it works steps 1 and 2 are
// short drawn loops (Jed's demo), playing only while on screen and the tab is
// showing. Everything that shows the board is the real board (PracticeBoard):
// step 3, the demo spot and the open tile.

const card = "frosted overflow-hidden rounded-tile";

const PHONE = "(max-width: 760px)";
function subscribePhone(onChange: () => void) {
  const query = window.matchMedia(PHONE);
  query.addEventListener("change", onChange);
  return () => query.removeEventListener("change", onChange);
}
/** True on a phone-sized screen. */
function usePhone(): boolean {
  return useSyncExternalStore(
    subscribePhone,
    () => window.matchMedia(PHONE).matches,
    () => false,
  );
}

function Loop({ className, label, children }: { className?: string; label: string; children: React.ReactNode }) {
  const ref = useRef<HTMLDivElement | null>(null);
  const running = useRunning(ref);
  return (
    <div ref={ref} role="img" aria-label={label} className={cn(card, "lp-loop", running && "lp-playing", className)}>
      <div data-picture aria-hidden className="contents">
        {children}
      </div>
    </div>
  );
}

export function UploadLoop() {
  return (
    <Loop label="Three files dropped in: a PDF, a spreadsheet and a photo. A board of player tiles appears.">
      <div className="lp-up-row">
        <span>⇪</span>
        <span>Drop files here</span>
      </div>
      <div className="lp-up-file">
        <span className="lp-fi" />
        MaxPreps printout.pdf
      </div>
      <div className={cn("lp-up-file", "lp-f2")}>
        <span className={cn("lp-fi", "lp-fi-xls")} />
        coach roster.xlsx
      </div>
      <div className={cn("lp-up-file", "lp-f3")}>
        <span className={cn("lp-fi", "lp-fi-img")} />
        IMG_2041.jpg
      </div>
      <div className="lp-up-bar">
        <i />
      </div>
      <div className="lp-up-tiles">
        {["3", "1", "13", "23"].map((n) => (
          <i key={`a${n}`}>
            <b>{n}</b>
          </i>
        ))}
        {["0", "00", "5", "33"].map((n) => (
          <i key={`h${n}`} className="lp-r">
            <b>{n}</b>
          </i>
        ))}
      </div>
    </Loop>
  );
}

export function NamesLoop() {
  return (
    <Loop label="A player's tile flags a missing pronunciation; nwah-CHOO-koo is typed in and saved for the season.">
      <div className="lp-say-tile">
        <div className="lp-st-hd">
          <span className="lp-nu">00</span>
          <div>
            <div className="lp-fn">Obinna · G · 5-11 · Jr</div>
            <div className="lp-ln">NWACHUKWU</div>
          </div>
        </div>
        <div className="lp-say-flag">
          <span className="lp-warn">! Pronunciation missing</span>
          <span className="lp-ok">✓ Saved for the season</span>
        </div>
        <div className="lp-say-input">
          <span className="lp-say-typed">nwah-CHOO-koo</span>
          <span className="lp-caret" />
        </div>
      </div>
    </Loop>
  );
}

/** Step 3: the real board, framed on the tile the next name opens, then on it open. */
export function CallLoop() {
  const ref = useRef<HTMLDivElement | null>(null);
  const running = useRunning(ref);
  const reduced = useReducedMotion();
  return (
    <div ref={ref} className={cn(card, "aspect-[4/3]")}>
      <BoardCanvas focus="[data-open], [data-next]" maxScale={1.2} className="size-full" label="The live board: a name is said and that player's tile opens.">
        <PracticeBoard running={running} still={reduced} start={4} />
      </BoardCanvas>
    </div>
  );
}

/** The demo spot: the whole board on a laptop; on a phone, close up on the tile the next name opens, then on it open. */
export function DemoBoard() {
  const ref = useRef<HTMLDivElement | null>(null);
  const running = useRunning(ref);
  const reduced = useReducedMotion();
  const phone = usePhone();
  return (
    <div ref={ref} className="overflow-hidden rounded-tile border border-rule shadow-[0_30px_70px_-30px_rgb(14_17_22/0.45)]">
      <BoardCanvas
        focus={phone ? "[data-open], [data-next]" : undefined}
        maxScale={1}
        className={phone ? "aspect-[4/3]" : "aspect-[16/10]"}
        label="StatCast's live board for a made-up basketball game, Kettle Creek at Ashford Glen. As each name is called, that player's tile opens with the pronunciation, stats and notes."
      >
        <PracticeBoard running={running} still={reduced} start={2} />
      </BoardCanvas>
    </div>
  );
}

/** "Never butcher a name": one open tile from the real board, with how to say the name. */
export function OpenTile() {
  return (
    <BoardCanvas
      focus="[data-open]"
      maxScale={1}
      className="aspect-[514/317] w-full rounded-tile"
      label="An open tile on the live board: Obinna Nwachukwu, number 00, with how to say the name, the stats and notes."
    >
      <PracticeBoard open="falcons-00" />
    </BoardCanvas>
  );
}

/** "Storylines, not just stats": the home team's real storyline board. */
export function StoryColumn() {
  return (
    <div
      role="img"
      aria-label="Ashford Glen's storyline board on the live screen: ten storylines, with the jersey number on each one about a player."
      className="mx-auto w-fit overflow-hidden rounded-tile border border-rule"
    >
      <div data-live-board inert aria-hidden className="grid h-[460px] w-[20rem] bg-page p-2 text-left text-ink">
        <StoryBoard team={PRACTICE_BOARD.home} stories={storiesOn(PRACTICE_RAIL, "home")} />
      </div>
    </div>
  );
}
