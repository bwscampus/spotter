"use client";

import { useState } from "react";
import { Button, buttonClass } from "@/components/ds/Button";
import { CopyByHand } from "@/components/ds/CopyByHand";
import { APP_NAME } from "@/lib/brand";

// Where each browser comes from: the makers' own download pages.
export const CHROME_DOWNLOAD = "https://www.google.com/chrome/";
export const EDGE_DOWNLOAD = "https://www.microsoft.com/edge/download";

/**
 * Firefox and other laptop browsers see this instead of sign-in and the app (SPEC,
 * Sign-In Screen; Jed, Dec 2): friendly, never a dead end. Both downloads,
 * one sentence on why, and the page's address to paste into the new browser.
 */
export function UseChromeOrEdge() {
  const [copied, setCopied] = useState(false);
  const [byHand, setByHand] = useState<string | null>(null);
  return (
    <div className="w-full max-w-[520px]">
      <h1 className="text-heading font-light">Use Chrome or Edge</h1>
      <p className="mt-4 text-lead text-slate">{APP_NAME}&rsquo;s live board listens through your microphone, and Chrome and Edge handle that best.</p>
      <div className="mt-10 flex flex-wrap gap-3">
        <a href={CHROME_DOWNLOAD} target="_blank" rel="noopener noreferrer" className={buttonClass("glass")}>
          Download Chrome
        </a>
        <a href={EDGE_DOWNLOAD} target="_blank" rel="noopener noreferrer" className={buttonClass("glass")}>
          Download Edge
        </a>
      </div>
      <p className="mt-10 text-slate">Already have one? Open this page there.</p>
      <Button
        variant="quiet"
        className="-ml-3"
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(window.location.href);
            setCopied(true);
            setByHand(null);
          } catch {
            setCopied(false);
            setByHand(window.location.href);
          }
        }}
      >
        {copied ? "Link copied" : "Copy this page's link"}
      </Button>
      <p className="mt-1 text-slate" aria-live="polite">
        {byHand ? <CopyByHand url={byHand} /> : null}
      </p>
    </div>
  );
}
