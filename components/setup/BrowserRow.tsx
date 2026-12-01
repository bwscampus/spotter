"use client";

import { useSyncExternalStore } from "react";
import { browserFamily, runsLiveBoard } from "@/lib/game/liveBrowser";

const subscribe = () => () => undefined;
const NAMES = { chrome: "Chrome", edge: "Edge", safari: "Safari", firefox: "Firefox", other: "This browser" };

/**
 * The "BROWSER" row of the setup summary. It says which browser this really
 * is, and whether the live board runs in it, instead of assuming Chrome.
 * Returns the row's value and its mark.
 */
export function useBrowserRow(): { value: string; mark: string; ok: boolean } {
  const family = useSyncExternalStore(
    subscribe,
    () => browserFamily(navigator.userAgent),
    () => null,
  );
  if (family === null) return { value: "Checking…", mark: "", ok: true };
  if (runsLiveBoard(family)) return { value: `${NAMES[family]} on this computer`, mark: "OK", ok: true };
  return { value: `${NAMES[family]}. The live board needs Chrome or Edge on a laptop.`, mark: "SWITCH", ok: false };
}

export function BrowserRow() {
  const row = useBrowserRow();
  return (
    <>
      <dd className="m-0">{row.value}</dd>
      <span className={`font-sb-mono text-xs font-semibold ${row.ok ? "text-sb-ok" : "text-sb-warn"}`}>{row.mark}</span>
    </>
  );
}
