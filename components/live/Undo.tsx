"use client";

import { useEffect, useRef } from "react";
import { buttonClass } from "@/components/ds/Button";

// "11 Okafor removed. Undo", at once after a double click takes someone off the board (Jed, Dec 30). It sits over the bottom of the
// board, never over the transcript, and appears and goes with no animation (TECH_RULES rule 2).

export type UndoItem = { kind: "player" | "story"; side: "home" | "away"; key: string; label: string };

/** TUNING: how long it stays. Pointing at it, or having the focus in it, keeps it up. Cmd or Ctrl+Z works after it's gone. */
const STAYS_MS = 10_000;

export function Undo({ open, item, more, onUndo, onClose }: { open: boolean; item: UndoItem | null; more: number; onUndo: () => void; onClose: () => void }) {
  const box = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    if (!open || !item) return;
    let timer = 0;
    const wait = () => {
      timer = window.setTimeout(() => (box.current?.matches(":hover, :focus-within") ? wait() : onClose()), STAYS_MS);
    };
    wait();
    return () => window.clearTimeout(timer);
  }, [open, item, onClose]);
  return (
    <div role="status" className="absolute bottom-14 left-1/2 z-20 -translate-x-1/2">
      {open && item ? (
        <div ref={box} data-undo className="flex max-w-[40rem] items-center gap-4 border border-ink bg-ink py-2 pr-2 pl-4 text-surface">
          <p className="min-w-0 truncate text-body">
            <span className="font-medium">{item.label}</span> removed{more > 0 ? `, and ${more} before it` : ""}
          </p>
          <button type="button" onClick={onUndo} className={buttonClass("primary", "min-h-10 shrink-0 px-5")}>
            Undo
          </button>
          <button type="button" onClick={onClose} aria-label="Dismiss" className="grid size-10 shrink-0 place-items-center text-title leading-none">
            ×
          </button>
        </div>
      ) : null}
    </div>
  );
}
