"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { liveBoardDetour } from "@/lib/game/liveBrowser";

/**
 * Sends a browser that can't run the live board to /use-chrome. Returns true
 * once this browser is known to be fine, so the page can hold off drawing
 * (and asking for the mic) until then.
 */
export function useLiveGate(): boolean {
  const router = useRouter();
  const [ok, setOk] = useState(false);

  useEffect(() => {
    const detour = liveBoardDetour();
    if (detour) router.replace(detour);
    // Checked once, after the page is in the browser: the server can't know which browser this is.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    else setOk(true);
  }, [router]);

  return ok;
}
