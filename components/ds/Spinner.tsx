import { cn } from "@/lib/utils";

// The moving parts of waiting (components/ds/Working.tsx): plain CSS
// animations from app/globals.css, so a server component can show them too.
// Each stays invisible on a quick action and fades in only once the wait is
// taking a while (Jed, Dec 1: "This can't be something that is always
// there"). Both hold still with reduced motion.

/** How long a wait runs before its animation shows. */
export const SHOW_SPINNER_AFTER_MS = 600;
export const SHOW_LINE_AFTER_MS = 1000;

/** The line on its own: a soft track with a light moving slowly along it. */
export function WorkingLine({ className }: { className?: string }) {
  return (
    <div
      aria-hidden="true"
      className={cn("relative h-1 w-full overflow-hidden rounded-pill bg-azure-100 opacity-0 animate-[sc-appear_300ms_ease-out_1000ms_forwards]", className)}
    >
      <div className="absolute inset-y-0 left-0 w-1/3 rounded-pill bg-gradient-to-r from-azure-100 via-signal to-azure-100 animate-[sc-working_2.2s_cubic-bezier(0.45,0,0.55,1)_infinite] motion-reduce:left-1/3 motion-reduce:animate-none" />
    </div>
  );
}

/** A small slow ring, for a busy button. */
export function Spinner({ className }: { className?: string }) {
  return (
    <span aria-hidden="true" className={cn("inline-flex shrink-0 overflow-hidden animate-[sc-appear-inline_200ms_ease-out_600ms_both]", className)}>
      <span className="inline-block size-[1.1em] shrink-0 rounded-full border-2 border-current border-r-transparent opacity-80 animate-[sc-turn_1.1s_linear_infinite] motion-reduce:animate-none" />
    </span>
  );
}
