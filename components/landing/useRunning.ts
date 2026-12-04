"use client";

import { useEffect, useState, useSyncExternalStore, type RefObject } from "react";

// The landing page's moving parts run only while someone can see them: the
// tab is showing, the part is on screen, and the visitor hasn't asked for
// reduced motion (Jed's demo, Dec 3).

const REDUCED = "(prefers-reduced-motion: reduce)";

function subscribeReduced(onChange: () => void) {
  const query = window.matchMedia(REDUCED);
  query.addEventListener("change", onChange);
  return () => query.removeEventListener("change", onChange);
}

/** True when the visitor asked for reduced motion. The server and the first render say false. */
export function useReducedMotion(): boolean {
  return useSyncExternalStore(
    subscribeReduced,
    () => window.matchMedia(REDUCED).matches,
    () => false,
  );
}

function subscribeHidden(onChange: () => void) {
  document.addEventListener("visibilitychange", onChange);
  return () => document.removeEventListener("visibilitychange", onChange);
}

/** True while the tab is showing. */
export function usePageVisible(): boolean {
  return useSyncExternalStore(
    subscribeHidden,
    () => !document.hidden,
    () => false,
  );
}

/** True while the element is at least partly on screen. */
export function useOnScreen(ref: RefObject<Element | null>): boolean {
  const [onScreen, setOnScreen] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const observer = new IntersectionObserver(([entry]) => setOnScreen(entry.isIntersecting), { threshold: 0.05 });
    observer.observe(el);
    return () => observer.disconnect();
  }, [ref]);
  return onScreen;
}

/** True when the element's animation should play: on screen, tab showing, motion allowed. */
export function useRunning(ref: RefObject<Element | null>): boolean {
  const onScreen = useOnScreen(ref);
  const visible = usePageVisible();
  const reduced = useReducedMotion();
  return onScreen && visible && !reduced;
}
