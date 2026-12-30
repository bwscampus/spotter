"use client";

import { useEffect, useRef, useState } from "react";
import { NO_TEAM_COLOR } from "@/lib/live/board";
import { cn } from "@/lib/utils";
import { Button } from "./Button";

// A team's color (Jed, Dec 29: "make sure there is a team color, or at least
// something for the announcer to edit"). The swatch opens the browser's own
// color picker. With no color it's an empty dashed ring, never a made-up one.

export function ColorLine({
  label,
  value,
  empty = "No color yet",
  onChange,
  className,
}: {
  label: string;
  /** "#rrggbb", or null. */
  value: string | null;
  /** What it says beside the empty swatch. */
  empty?: string;
  /** Once a color is settled on, not at every move through the picker. */
  onChange: (color: string | null) => void;
  className?: string;
}) {
  const input = useRef<HTMLInputElement | null>(null);
  // The color under the pointer while the picker is open.
  const [trying, setTrying] = useState<string | null>(null);
  // What the picker opens on. Backing out of it puts this back, which isn't a pick: gray is never saved for a team with no color.
  const start = value ?? NO_TEAM_COLOR;
  const settle = useRef<((color: string) => void) | null>(null);
  useEffect(() => {
    settle.current = (color) => {
      if (color !== start) onChange(color);
    };
  });
  useEffect(() => {
    const el = input.current;
    if (!el) return;
    // The browser's own "change" comes once, as the picker closes; React's comes at every move.
    const done = () => {
      setTrying(null);
      settle.current?.(el.value);
    };
    el.addEventListener("change", done);
    return () => el.removeEventListener("change", done);
  }, []);
  const shown = trying ?? value;
  return (
    <div className={className}>
      <span className="text-slate" aria-hidden="true">
        {label}
      </span>
      <div className="mt-1 flex flex-wrap items-center gap-x-3">
        <label
          className={cn(
            "relative size-12 shrink-0 cursor-pointer rounded-pill border-2 focus-within:outline-3 focus-within:outline-offset-2 focus-within:outline-signal",
            shown ? "border-edge" : "border-dashed border-edge",
          )}
          style={shown ? { background: shown } : undefined}
        >
          <input
            ref={input}
            type="color"
            aria-label={label}
            className="absolute inset-0 size-full cursor-pointer opacity-0"
            value={trying ?? start}
            onChange={(event) => setTrying(event.target.value === start ? null : event.target.value)}
          />
        </label>
        <span className={shown ? undefined : "text-slate"}>{shown ? shown.toUpperCase() : empty}</span>
        <Button variant="quiet" className="px-1" onClick={() => input.current?.click()}>
          {value ? "Change" : "Pick a color"}
        </Button>
        {value ? (
          <Button variant="quiet" className="px-1" aria-label={`Remove ${label.toLowerCase()}`} onClick={() => onChange(null)}>
            Remove
          </Button>
        ) : null}
      </div>
    </div>
  );
}
