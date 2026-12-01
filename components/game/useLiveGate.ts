"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState, useSyncExternalStore } from "react";
import { liveBoardDetour } from "@/lib/game/liveBrowser";

/**
 * Sends a browser that can't run the live board to /use-chrome. Returns true
 * once this browser is known to be fine, so the page can hold off drawing
 * (and asking for the mic) until then.
 */
export function useLiveGate(redirect = true): boolean {
  const router = useRouter();
  const [ok, setOk] = useState(false);

  useEffect(() => {
    const detour = liveBoardDetour();
    // `redirect` off: the caller deals with a browser that can't run the board itself.
    if (detour && !redirect) return;
    if (detour) router.replace(detour);
    // Checked once, after the page is in the browser: the server can't know which browser this is.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    else setOk(true);
  }, [router, redirect]);

  return ok;
}

/**
 * The same check with no redirect, for a page that has something else to
 * offer (setup's Try it step): true when the live board runs in this browser,
 * false when it doesn't, null until the browser has been looked at.
 */
export function useRunsLiveBoard(): boolean | null {
  return useSyncExternalStore(
    subscribeNever,
    () => liveBoardDetour() === null,
    () => null,
  );
}

const subscribeNever = () => () => undefined;
