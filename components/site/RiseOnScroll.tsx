"use client";

import { useEffect } from "react";

/**
 * Lets a page's sections rise into place as they scroll into view (design:
 * W-Home, 220 ms). Put it once on the page and mark each section `data-rise`.
 *
 * Nothing is hidden until this runs, so a page with no JavaScript, or a
 * visitor who asked for less motion, simply sees everything. The styles are
 * in app/globals.css (.sb-rise-on).
 */
export function RiseOnScroll() {
  useEffect(() => {
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches || !("IntersectionObserver" in window)) return;
    const root = document.documentElement;
    root.classList.add("sb-rise-on");
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue;
          entry.target.classList.add("sb-risen");
          observer.unobserve(entry.target);
        }
      },
      { threshold: 0.1 },
    );
    for (const element of document.querySelectorAll("[data-rise]")) observer.observe(element);
    return () => {
      observer.disconnect();
      root.classList.remove("sb-rise-on");
    };
  }, []);
  return null;
}
