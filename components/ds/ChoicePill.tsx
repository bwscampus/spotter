import { Check } from "lucide-react";
import type { ButtonHTMLAttributes } from "react";
import { cn } from "@/lib/utils";

// A choice you tap on and off (aria-pressed), for picking several of a few.
// - Solid: frosted glass with a control edge.
// - soon: dotted and a little see-through, for things we don't have yet but
//   still want to hear about (SPEC, User Onboarding).
// Picked: a deep azure edge and a light azure wash with a check, so it reads
// as chosen without competing with the one filled button on the screen. The
// check sits in the pill's own padding, so picking never changes its width
// or moves the pills beside it.
// Text is 18px in both sizes; "small" is only a shorter pill.
const base =
  "relative inline-flex items-center justify-center gap-2 rounded-pill border px-8 text-body transition-[background-color,color,border-color,opacity] duration-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-signal [&_svg]:size-4 [&_svg]:shrink-0";

export function ChoicePill({
  selected,
  soon = false,
  size = "regular",
  className,
  children,
  type = "button",
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { selected: boolean; soon?: boolean; size?: "regular" | "small" }) {
  return (
    <button
      type={type}
      aria-pressed={selected}
      data-soon={soon || undefined}
      className={cn(
        base,
        size === "small" ? "min-h-10" : "min-h-12",
        soon
          ? selected
            ? "border-dashed border-azure bg-azure/[0.06] text-azure"
            : "border-dashed border-edge bg-transparent text-slate opacity-80 hover:bg-ink/[0.05] hover:opacity-100"
          : selected
            ? "border-azure bg-azure/[0.1] text-azure"
            : "frosted-strong border-edge/60 text-ink hover:bg-ink/[0.07]",
        className,
      )}
      {...props}
    >
      {selected ? <Check aria-hidden="true" strokeWidth={2.5} className="absolute left-3" /> : null}
      {children}
    </button>
  );
}
