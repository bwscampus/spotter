"use client";

import { ArrowDown, ArrowUp, type LucideIcon } from "lucide-react";
import type { ButtonHTMLAttributes } from "react";
import { cn } from "@/lib/utils";

// The pieces of a list of rows (Teams, Games): rows are separated by a thin
// line, never boxed (SPEC). A heading that sorts, and a small icon button for
// a row's own action, such as Delete.

/**
 * A column heading that sorts its rows. The arrow shows only on the sorted
 * column, pointing the way it's sorted; the space is kept so headings don't move.
 */
export function SortHeading({ label, sorted, onSort }: { label: string; sorted: "asc" | "desc" | null; onSort: () => void }) {
  const Arrow = sorted === "asc" ? ArrowUp : ArrowDown;
  return (
    <button
      type="button"
      onClick={onSort}
      className={cn("inline-flex min-h-12 items-center gap-1.5 py-2 text-left text-slate transition-colors hover:text-ink", sorted && "text-ink")}
    >
      {label}
      <Arrow aria-hidden="true" className={cn("size-4 shrink-0", !sorted && "invisible")} />
    </button>
  );
}

/**
 * An icon with no words beside it: 48px to press, its name for screen readers.
 * `tone="danger"` turns red on hover, for Delete.
 */
export function IconButton({
  icon: Icon,
  label,
  tone = "plain",
  className,
  ...props
}: Omit<ButtonHTMLAttributes<HTMLButtonElement>, "children"> & { icon: LucideIcon; label: string; tone?: "plain" | "danger" }) {
  return (
    <button
      type="button"
      aria-label={label}
      className={cn(
        "inline-flex size-12 items-center justify-center rounded-pill text-slate transition-colors",
        tone === "danger" ? "hover:text-danger" : "hover:text-ink",
        className,
      )}
      {...props}
    >
      <Icon aria-hidden="true" className="size-5" />
    </button>
  );
}
