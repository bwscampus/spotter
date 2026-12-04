"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { cn } from "@/lib/utils";

// =============================================================================
// Draws a 1280x800 board (PracticeBoard) at any size on the landing page: the
// board lays itself out at the laptop size it's built for, then one transform
// scales it to its box, so it looks exactly as it does in the booth.
//
// `focus` frames part of the board instead of all of it, scaled to fill the
// box: a CSS selector for what to frame (the first match wins; "a, b" tries a
// first). The frame follows the board as tiles open and close (a
// MutationObserver on their attributes), jumping, not animating, like the board.
// =============================================================================

export const BOARD_W = 1280;
export const BOARD_H = 800;

/** Space kept around a framed part, in board pixels. */
const PAD = 12;

export function BoardCanvas({
  children,
  focus,
  maxScale = 1.4,
  className,
  label,
}: {
  children: ReactNode;
  focus?: string;
  maxScale?: number;
  className?: string;
  /** What the board shows, for screen readers (the board itself is hidden from them). */
  label: string;
}) {
  const box = useRef<HTMLDivElement | null>(null);
  const canvas = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const outer = box.current;
    const inner = canvas.current;
    if (!outer || !inner) return;

    const place = () => {
      const w = outer.clientWidth;
      const h = outer.clientHeight;
      if (!w || !h) return;
      let target: HTMLElement | null = null;
      if (focus) {
        for (const selector of focus.split(",")) {
          target = inner.querySelector<HTMLElement>(selector.trim());
          if (target) break;
        }
      }
      if (!target) {
        const s = Math.min(w / BOARD_W, h / BOARD_H);
        inner.style.transform = `translate(${((w - BOARD_W * s) / 2).toFixed(2)}px, ${((h - BOARD_H * s) / 2).toFixed(2)}px) scale(${s.toFixed(5)})`;
        return;
      }
      // The target's box in board pixels: offsets up to the canvas don't change with the transform.
      let x = 0;
      let y = 0;
      for (let el: HTMLElement | null = target; el && el !== inner; el = el.offsetParent as HTMLElement | null) {
        x += el.offsetLeft;
        y += el.offsetTop;
      }
      const rw = target.offsetWidth + PAD * 2;
      const rh = target.offsetHeight + PAD * 2;
      const s = Math.min(w / rw, h / rh, maxScale);
      const tx = w / 2 - (x - PAD + rw / 2) * s;
      const ty = h / 2 - (y - PAD + rh / 2) * s;
      inner.style.transform = `translate(${tx.toFixed(2)}px, ${ty.toFixed(2)}px) scale(${s.toFixed(5)})`;
    };

    place();
    // The board lays out again once its font arrives; frame it again then.
    let alive = true;
    void document.fonts?.ready.then(() => alive && place());
    const resize = new ResizeObserver(place);
    resize.observe(outer);
    const changes = focus ? new MutationObserver(place) : null;
    changes?.observe(inner, { subtree: true, attributes: true, attributeFilter: ["data-open", "data-next", "hidden"] });
    return () => {
      alive = false;
      resize.disconnect();
      changes?.disconnect();
    };
  }, [focus, maxScale]);

  return (
    <div ref={box} role="img" aria-label={label} className={cn("relative overflow-hidden bg-page", className)}>
      {/* The board's root positions its tiles from here (offsetParent). */}
      <div ref={canvas} className="absolute top-0 left-0 origin-top-left" style={{ width: BOARD_W, height: BOARD_H }}>
        {children}
      </div>
    </div>
  );
}
