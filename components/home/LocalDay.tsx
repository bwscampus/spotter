"use client";

import { useSyncExternalStore } from "react";

const subscribe = () => () => undefined;

/**
 * "Nov 28" for a moment in time, in the browser's own time zone: a game
 * called at 8 pm Pacific is saved as the next day in UTC, so the server can't
 * say which day it was. Nothing is drawn until the browser has the page.
 */
export function LocalDay({ iso }: { iso: string }) {
  const text = useSyncExternalStore(
    subscribe,
    () => {
      const date = new Date(iso);
      return Number.isNaN(date.getTime()) ? "" : date.toLocaleDateString("en-US", { month: "short", day: "numeric" });
    },
    () => "",
  );
  return <>{text}</>;
}
