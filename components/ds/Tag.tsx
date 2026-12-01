import type { ReactNode } from "react";

// =============================================================================
// A small mono label with a thin border in its own colour: "OK", "DRAFT",
// "2 PRONUNCIATIONS". The words carry the meaning; the colour only backs them up.
// =============================================================================

export type TagTone = "ink" | "ok" | "warn" | "stamp" | "muted";

const TONES: Record<TagTone, string> = {
  ink: "text-sb-ink",
  ok: "text-sb-ok",
  warn: "text-sb-warn",
  stamp: "text-sb-stamp",
  muted: "text-sb-ink-3",
};

export function Tag({ tone = "ink", children }: { tone?: TagTone; children: ReactNode }) {
  return (
    <span className={`inline-flex items-center gap-1.5 whitespace-nowrap border border-current px-[7px] py-[3px] font-sb-mono text-xs font-semibold ${TONES[tone]}`}>
      {children}
    </span>
  );
}
