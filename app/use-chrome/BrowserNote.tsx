"use client";

import { useEffect, useState } from "react";
import { Button } from "@/components/ds/Button";
import { browserFamily } from "@/lib/game/liveBrowser";

// The two parts of the "Use Chrome or Edge" page that need the browser itself:
// naming the browser you are in, and copying this page's link.

const KICKERS: Record<string, string> = {
  safari: "YOU'RE USING SAFARI",
  firefox: "YOU'RE USING FIREFOX",
};
const DEFAULT_KICKER = "THIS BROWSER ISN'T SUPPORTED YET";

/** The small line over the heading. It can only be worked out in the browser, so it starts as the plain one. */
export function BrowserKicker() {
  const [kicker, setKicker] = useState(DEFAULT_KICKER);
  useEffect(() => {
    // Read once, after the page is in the browser: the server can't know which browser this is.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setKicker(KICKERS[browserFamily(navigator.userAgent)] ?? DEFAULT_KICKER);
  }, []);
  return <p className="m-0 font-sb-mono text-[13px] font-semibold tracking-[.06em] text-sb-stamp">{kicker}</p>;
}

/** Copies the address of the page you were sent here from, so it can be pasted into Chrome or Edge. */
export function CopyLink() {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(window.location.origin);
      setCopied(true);
    } catch {
      // The browser refused. The address bar still has it.
      setCopied(false);
    }
  };
  return (
    <Button variant="outline" onClick={() => void copy()}>
      {copied ? "Link copied" : "Copy this site's link"}
    </Button>
  );
}
