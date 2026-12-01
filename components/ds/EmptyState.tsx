import type { ReactNode } from "react";
import { Box } from "./Surface";

// =============================================================================
// What a list shows when it has nothing in it yet (docs/DESIGN_HANDOFF.md,
// X-System): a yellow square with a mark, what's missing, and what to do next.
// =============================================================================

export function EmptyState({
  glyph,
  title,
  children,
  action,
}: {
  /** One character for the yellow square: "+", "✓". Decoration only. */
  glyph: string;
  /** "No teams yet" */
  title: string;
  /** One or two sentences on what goes here and how to add the first one. */
  children: ReactNode;
  /** Usually one primary ButtonLink. Leave it out when there is nothing to do yet. */
  action?: ReactNode;
}) {
  return (
    <Box className="flex min-h-[170px] items-center gap-[22px] px-7 py-[26px]">
      <span
        aria-hidden="true"
        className="grid h-16 w-16 flex-none place-items-center border-[3px] border-sb-ink bg-sb-highlighter font-sb-mono text-[26px] font-bold"
      >
        {glyph}
      </span>
      <div>
        <h2 className="m-0 font-sb-cond text-2xl font-bold leading-[1.05]">{title}</h2>
        <p className="mt-1.5 mb-0 text-[15px] text-sb-ink-2">{children}</p>
        {action && <div className="mt-3">{action}</div>}
      </div>
    </Box>
  );
}
