"use client";

import Link from "next/link";
import { ButtonLink } from "@/components/ds/Button";
import { DEMO_PAGE_NAMES, HOW_HREF, signUpHref } from "@/lib/site/links";
import { DemoBoard } from "./DemoBoard";
import { DEMO_MESSAGES, useDemoBoard } from "./useDemoBoard";

// =============================================================================
// /demo (design: W-Demo): the board on the whole page, with made-up teams.
// Tap a player, or press Start listening on the board and say a name.
// =============================================================================

const CHIP =
  "inline-flex min-h-11 cursor-pointer items-center border border-sb-ink bg-white px-3 font-sb-sans text-[15px] font-semibold text-sb-ink hover:bg-sb-highlighter";

export function DemoPage() {
  const { boardRef, ...demo } = useDemoBoard();
  return (
    <div className="flex flex-col">
      <section className="flex flex-wrap items-end justify-between gap-x-7 gap-y-3 border-b-2 border-sb-ink px-[clamp(16px,3vw,32px)] pt-[18px] pb-3.5">
        <div className="min-w-0 flex-[1_1_420px]">
          <h1 className="m-0 font-sb-cond text-[clamp(28px,2.6vw,38px)] leading-[1.02] font-bold">Valley Ridge vs. Harbor Prep. You&apos;re on the call.</h1>
          <p className="mt-1.5 mb-0 text-base leading-normal text-sb-ink-2">
            Tap any player, or press <b>Start listening</b> on the board and say a name. Press <b>Flip possession</b> when the ball changes hands. Uses your
            browser&apos;s speech recognition.
          </p>
        </div>
        <Link href={HOW_HREF} className="inline-flex min-h-11 items-center text-[15px] font-medium text-sb-ink underline hover:text-sb-stamp">
          How the real thing gets built
        </Link>
      </section>
      <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1.5 border-b border-sb-ink bg-sb-paper-2 px-[clamp(16px,3vw,32px)] py-2">
        <span className="font-sb-mono text-[13px] font-semibold">TRY SAYING:</span>
        {DEMO_PAGE_NAMES.map((name) => (
          <button key={name.key} type="button" className={CHIP} onClick={() => demo.open(name.key)}>
            {name.name}
          </button>
        ))}
        <span role="status" className="ml-auto font-sb-mono text-sm font-medium text-sb-ink-2">
          {demo.message || DEMO_MESSAGES.idle}
        </span>
      </div>
      {/* The board is built for a laptop. On a phone it keeps its width and scrolls sideways. */}
      <div className="overflow-x-auto bg-white" tabIndex={0} role="region" aria-label="The demo board. Scroll sideways on a small screen.">
        <div className="h-[calc(100vh-293px)] min-h-[640px] min-w-[1100px] text-[clamp(14px,1.1vw,17px)]">
          <DemoBoard boardRef={boardRef} demo={demo} />
        </div>
      </div>
      <div className="sticky bottom-0 z-20 flex flex-wrap items-center justify-between gap-x-6 gap-y-2.5 bg-sb-ink px-[clamp(16px,3vw,32px)] py-3 text-sb-paper">
        <span className="text-[17px] leading-[1.3] font-semibold">
          Like it? Build this board for your next game. <span className="font-normal text-sb-rule">Free while we launch.</span>
        </span>
        <ButtonLink variant="primary" href={signUpHref("demo")} className="min-h-12 px-[22px] text-base">
          Try it free
        </ButtonLink>
      </div>
    </div>
  );
}
