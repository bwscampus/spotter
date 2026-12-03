"use client";

import { cn } from "@/lib/utils";

// An on/off switch with its label. A real button with role="switch", 48px tall to tap.
// `hideLabel`: the label is only for screen readers, when a column heading already says it (Games' reminder emails).
export function Switch({
  label,
  checked,
  onChange,
  className,
  hideLabel = false,
}: {
  label: string;
  checked: boolean;
  onChange: (next: boolean) => void;
  className?: string;
  hideLabel?: boolean;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      onClick={() => onChange(!checked)}
      className={cn("inline-flex min-h-12 items-center gap-3 text-slate", className)}
    >
      <span className={cn(hideLabel && "sr-only")}>{label}</span>
      <span
        className={cn(
          "relative inline-flex h-7 w-12 shrink-0 items-center rounded-pill transition-[background-color] duration-200",
          checked ? "bg-azure" : "bg-edge",
        )}
      >
        <span
          className={cn("absolute size-5 rounded-pill bg-surface transition-transform duration-200", checked ? "translate-x-6" : "translate-x-1")}
          aria-hidden="true"
        />
      </span>
    </button>
  );
}
