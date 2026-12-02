"use client";

import { useSyncExternalStore } from "react";

// True once React runs in the browser. Before that, a click on a form's button
// would submit it the browser's own way, so forms keep their buttons off until then.
const noSubscribe = () => () => {};

export function useHydrated(): boolean {
  return useSyncExternalStore(
    noSubscribe,
    () => true,
    () => false,
  );
}
