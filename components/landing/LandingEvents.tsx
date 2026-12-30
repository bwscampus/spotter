"use client";

import { useEffect } from "react";
import { isBrowserEvent, visitSource } from "@/lib/analytics/events";
import { track } from "@/lib/analytics/track";

// The landing page's visitor events (SPEC, Usage Analytics): home_viewed on a
// phone or a laptop, and a click on anything marked data-track (the demo, Send
// to my laptop, Sign in / Create an account). Codes only, no cookie.

// Once per page load: React runs this effect twice in development, and the funnel counts visits anyway.
let viewed = false;

export function LandingEvents() {
  useEffect(() => {
    if (!viewed) {
      viewed = true;
      track("home_viewed", {
        device: window.matchMedia("(width < 48rem) and (pointer: coarse)").matches ? "phone" : "laptop",
        source: visitSource(document.referrer, window.location.search, window.location.hostname),
      });
    }
    const onClick = (event: MouseEvent) => {
      const name = (event.target as Element | null)?.closest?.("[data-track]")?.getAttribute("data-track");
      if (isBrowserEvent(name)) track(name);
    };
    document.addEventListener("click", onClick, { capture: true });
    return () => document.removeEventListener("click", onClick, { capture: true });
  }, []);
  return null;
}
