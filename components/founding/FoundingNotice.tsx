"use client";

import { useSyncExternalStore } from "react";
import { Button } from "@/components/ds/Button";
import { FOUNDING_LINE } from "@/components/founding/CodePanel";
import { GlassPanel } from "@/components/ds/Glass";

// The one-time confirmation on Home for a new Founding Announcer (Jed, Dec 7): their card code was
// used while they signed up, so this is the first they see of it. Continue puts it away for good in
// this browser. It stays hidden until the browser has been asked, so it never flashes.

const KEY = "statcast.founding-seen";
const listeners = new Set<() => void>();

function seen(): boolean {
  try {
    return window.localStorage.getItem(KEY) === "1";
  } catch {
    return false;
  }
}
const subscribe = (fn: () => void) => {
  listeners.add(fn);
  return () => listeners.delete(fn);
};

/** Puts the Home notice away for good in this browser (also the /join confirmation's Continue: they've seen it). */
export function markFoundingSeen(): void {
  try {
    window.localStorage.setItem(KEY, "1");
  } catch {
    // A private window: it shows again next time, which is harmless.
  }
  listeners.forEach((fn) => fn());
}

export function FoundingNotice({ always = false }: { always?: boolean }) {
  // Server snapshot true: nothing is drawn until the browser has answered.
  const hidden = useSyncExternalStore(subscribe, seen, () => true);
  if (hidden && !always) return null;
  return (
    <GlassPanel className="mb-section px-8 py-8 sm:px-10" role="status">
      <h2 className="text-title font-light">Founding Announcer</h2>
      <p className="mt-2 text-lead text-slate">{FOUNDING_LINE}</p>
      <Button className="mt-6" onClick={markFoundingSeen}>
        Continue
      </Button>
    </GlassPanel>
  );
}
