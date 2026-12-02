"use client";

import { TriangleAlert } from "lucide-react";
import { useState } from "react";
import { cn } from "@/lib/utils";

/**
 * Information more than eight days old (SPEC, Teams): "just an orange warning
 * sign, and when the user hovers over it, it should say the number of days and
 * just 'may not be up-to-date'". It shows on hover and on keyboard focus, closes
 * with Escape, and its words are always the button's name for screen readers.
 * `align="end"` (the default) opens it leftwards, for icons near the right edge.
 */
export function StaleWarning({ days, align = "end" }: { days: number; align?: "start" | "center" | "end" }) {
  const [dismissed, setDismissed] = useState(false);
  const text = `${days} days. May not be up-to-date.`;
  return (
    <span className="group/stale relative inline-flex" onMouseLeave={() => setDismissed(false)} onBlur={() => setDismissed(false)}>
      <button
        type="button"
        className="inline-flex size-12 items-center justify-center rounded-pill text-warning"
        aria-label={text}
        onKeyDown={(e) => {
          if (e.key === "Escape") setDismissed(true);
        }}
      >
        <TriangleAlert aria-hidden="true" className="size-5" />
      </button>
      <span
        role="tooltip"
        aria-hidden="true"
        className={cn(
          "frosted-strong pointer-events-none absolute bottom-full mb-1 w-max whitespace-nowrap rounded-md px-4 py-2 text-ink opacity-0 transition-opacity duration-150",
          !dismissed && "group-focus-within/stale:opacity-100 group-hover/stale:opacity-100",
          align === "end" ? "right-0" : align === "start" ? "left-0" : "left-1/2 -translate-x-1/2",
        )}
      >
        {text}
      </span>
    </span>
  );
}
