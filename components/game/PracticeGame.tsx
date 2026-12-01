"use client";

import Link from "next/link";
import { useMemo } from "react";
import { LiveScreen } from "@/components/live/LiveScreen";
import type { TemplateId } from "@/lib/board/types";
import { buildPracticeGame, practiceNames, type PracticeSport } from "@/lib/practice/practiceGame";
import { useLiveGate, useRunsLiveBoard } from "./useLiveGate";

/**
 * Practice mode (docs/SPEC.md section 7): the real live board, mic, Deepgram
 * and matcher, on two made-up teams. Nothing is saved, counted or logged.
 *
 * `sport` and `template` are the account's own choices from setup, so the
 * practice board is the board they will call from. `fill="box"` puts it under
 * setup's bar instead of over the whole window.
 */
export function PracticeGame({
  hasApiKey,
  nextHref,
  nextLabel,
  sport = "football",
  template = null,
  homeSide,
  fill = "window",
}: {
  hasApiKey: boolean;
  nextHref: string;
  nextLabel: string;
  sport?: PracticeSport;
  template?: TemplateId | null;
  homeSide?: "left" | "right";
  fill?: "window" | "box";
}) {
  // On its own page a browser that can't run the board is sent to /use-chrome. Inside setup it is
  // told so in place, and setup carries on: nobody should be thrown out of setup at step 3.
  const inSetup = fill === "box";
  const gate = useLiveGate(!inSetup);
  const runs = useRunsLiveBoard();
  const allowed = inSetup ? runs === true : gate;
  // Built once and kept: the live screen needs the same game object on every render.
  const practice = useMemo(
    () => ({
      game: buildPracticeGame(sport),
      rail: {
        names: practiceNames(sport),
        nextHref,
        nextLabel,
        tip: "Tip: Full screen (top right of the board) hides your tabs and address bar.",
      },
    }),
    [nextHref, nextLabel, sport],
  );
  if (inSetup && runs === false) {
    return (
      <div className="sb box-border flex h-full items-start justify-center bg-sb-paper px-[clamp(16px,4vw,48px)] py-10">
        <div className="max-w-[640px] border-2 border-sb-ink bg-white p-6">
          <h2 className="m-0 font-sb-cond text-[28px] leading-[1.1] font-bold">Practice needs Chrome or Edge on a laptop.</h2>
          <p className="mt-2.5 mb-0 text-[17px] leading-normal text-sb-ink-2">
            The live board listens to your mic and turns names into boxes. Right now that only works reliably in Chrome and Edge on a laptop. Finish
            setup here, then open practice there any time.
          </p>
          <Link href={nextHref} className="mt-5 inline-flex min-h-12 items-center bg-sb-stamp px-[22px] text-base font-semibold text-white no-underline hover:bg-sb-stamp-dark">
            {nextLabel}
          </Link>
        </div>
      </div>
    );
  }
  if (!allowed) return null;
  return <LiveScreen hasApiKey={hasApiKey} practice={practice} template={template} homeSide={homeSide} fill={fill} />;
}
