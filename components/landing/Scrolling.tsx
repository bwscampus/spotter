"use client";

import Lenis from "lenis";
import "lenis/dist/lenis.css";
import { useEffect, useState } from "react";
import { buttonClass, type ButtonVariant } from "@/components/ds/Button";
import { cn } from "@/lib/utils";

// Smooth scrolling for the landing page (Jed's demo): Lenis, with a mouse or
// trackpad only (a touch screen keeps its own scrolling), and never with
// reduced motion. "See a demo" glides down to the demo through it.

let lenis: Lenis | null = null;

export function SmoothScroll() {
  useEffect(() => {
    if (window.matchMedia("(pointer: coarse)").matches || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const made = new Lenis({ lerp: 0.09, autoRaf: true });
    lenis = made;
    return () => {
      made.destroy();
      if (lenis === made) lenis = null;
    };
  }, []);
  return null;
}

/** Scrolls to an element on the page: smoothly, unless the visitor asked for reduced motion. */
export function scrollToId(id: string) {
  const target = document.getElementById(id);
  if (!target) return;
  if (lenis) lenis.scrollTo(target, { offset: -24, duration: 1.4 });
  else target.scrollIntoView({ behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
}

/** "See a demo", with its arrow nudging toward the demo. */
export function DemoButton({ up = false, variant = "primary" }: { up?: boolean; variant?: ButtonVariant }) {
  return (
    <a
      href="#demo"
      data-track="demo_tried"
      className={buttonClass(variant)}
      onClick={(event) => {
        event.preventDefault();
        scrollToId("demo");
      }}
    >
      See a demo
      <svg className={cn("lp-arrow", up && "lp-arrow-up")} viewBox="0 0 16 22" aria-hidden>
        <path d={up ? "M8 21V2M1.5 8.5 8 2l6.5 6.5" : "M8 1v19M1.5 13.5 8 20l6.5-6.5"} fill="none" stroke="currentColor" strokeWidth="1.6" />
      </svg>
    </a>
  );
}

/** Copies the site's address, for opening on a laptop. Says so on the button for a moment. */
export function CopyLink({ className }: { className?: string }) {
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    if (!copied) return;
    const t = window.setTimeout(() => setCopied(false), 2400);
    return () => window.clearTimeout(t);
  }, [copied]);
  return (
    <button
      type="button"
      data-track="send_to_laptop_clicked"
      className={buttonClass("quiet", className)}
      onClick={async () => {
        const url = `${window.location.origin}/`;
        try {
          await navigator.clipboard.writeText(url);
          setCopied(true);
        } catch {
          window.prompt("Copy this link:", url);
        }
      }}
    >
      <span aria-live="polite">{copied ? "Link copied. Open it on your laptop." : "Copy link"}</span>
    </button>
  );
}
