"use client";

import { useEffect } from "react";
import { TOUCH_COOKIE } from "@/lib/device";

const RELOADED = "sc_touch_reloaded";

/** A Mac User-Agent with a touch screen is an iPad (iPadOS asks for the desktop site). */
export function isTouchMac(): boolean {
  return /\bMacintosh\b/.test(navigator.userAgent) && navigator.maxTouchPoints > 0;
}

/**
 * Tells the server an iPad is a tablet: it can't from the User-Agent, which
 * reads as a Mac (lib/device.ts). Sets TOUCH_COOKIE once; `reload` reloads so
 * a page the server drew for a laptop is drawn again for the tablet.
 */
export function TouchHint({ reload = false }: { reload?: boolean }) {
  useEffect(() => {
    if (!isTouchMac()) return;
    if (!document.cookie.split(/;\s*/).includes(`${TOUCH_COOKIE}=1`)) {
      document.cookie = `${TOUCH_COOKIE}=1; path=/; max-age=31536000; samesite=lax`;
    }
    // A page drawn for a laptop (another TouchHint may have just set the cookie):
    // draw it again, once, now that the server can see it's a tablet.
    if (reload && sessionStorage.getItem(RELOADED) !== window.location.href) {
      sessionStorage.setItem(RELOADED, window.location.href);
      window.location.reload();
    }
  }, [reload]);
  return null;
}
