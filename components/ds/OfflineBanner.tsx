"use client";

import { useOnline } from "@/lib/ui/useOnline";

// =============================================================================
// The banner under the header while the internet is down
// (docs/DESIGN_HANDOFF.md, X-System). It stays until the connection is back.
// The live board has its own version of this in its alert strip.
// =============================================================================

export const OFFLINE_HEADLINE = "You're offline.";
export const OFFLINE_BODY = "Changes you make now won't save until you're back. We'll keep trying.";

/** The banner itself, always drawn. Pages use <OfflineBanner>, which shows it only when offline. */
export function OfflineNotice() {
  return (
    <div className="flex flex-wrap items-center gap-x-3.5 gap-y-1 bg-sb-ink px-6 py-2.5 text-[15px] font-medium text-white">
      <span aria-hidden="true" className="h-3 w-3 flex-none border-2 border-sb-highlighter" />
      <b>{OFFLINE_HEADLINE}</b>
      <span>{OFFLINE_BODY}</span>
    </div>
  );
}

export function OfflineBanner() {
  const online = useOnline();
  // The status region is always on the page, so a screen reader announces the banner when it appears.
  return <div role="status">{!online && <OfflineNotice />}</div>;
}
