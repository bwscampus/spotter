"use client";

import { useEffect, useRef } from "react";
import { buttonClass } from "@/components/ds/Button";

// =============================================================================
// The square pop-up a booth partner sees in the middle of the board (Jed,
// Dec 6): "Dana Reyes ended the game." with Close and Continue, or "Dana
// Reyes removed you from this game." with Close only. Close leaves the board;
// Continue keeps the partner's own board open, alone, with no shared tiles.
// Square, flat and instant like the rest of the live board (TECH_RULES rule
// 2): no glass, no animation.
// =============================================================================

export type BoothNoticeKind = "ended" | "removed";

export function BoothNotice({ kind, host, onClose, onContinue }: { kind: BoothNoticeKind; host: string; onClose: () => void; onContinue?: () => void }) {
  const first = useRef<HTMLButtonElement | null>(null);
  useEffect(() => first.current?.focus(), []);
  const ended = kind === "ended";
  return (
    <div className="absolute inset-0 z-30 grid place-items-center bg-black/50">
      <div
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="booth-notice-title"
        aria-describedby="booth-notice-body"
        className="grid aspect-square w-[26rem] content-center border-2 border-ink bg-surface p-10 text-center"
      >
        <h2 id="booth-notice-title" className="text-heading font-light text-balance">
          {ended ? `${host} ended the game.` : `${host} removed you from this game.`}
        </h2>
        <p id="booth-notice-body" className="mt-4 text-lead text-slate">
          {ended ? "Continue keeps your board open, just for you. Names you say still open your tiles." : "Your board no longer gets their tiles."}
        </p>
        <div className="mt-10 flex justify-center gap-3">
          {ended && onContinue ? (
            <button ref={first} type="button" onClick={onContinue} className={buttonClass("primary", "min-h-12 px-6")}>
              Continue
            </button>
          ) : null}
          <button
            ref={ended && onContinue ? undefined : first}
            type="button"
            onClick={onClose}
            className={buttonClass(ended && onContinue ? "quiet" : "primary", "min-h-12 border border-edge px-6")}
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
}
