"use client";

import LiquidGlass from "liquid-glass-react";
import { useEffect, useRef, useState, type HTMLAttributes, type ReactNode } from "react";
import { canDrawLiquidGlass } from "@/lib/glass";
import { cn } from "@/lib/utils";

/** Frosted glass (CSS backdrop blur): bars, panels, menus. Works in every browser we support. */
export function GlassPanel({ className, ...props }: HTMLAttributes<HTMLDivElement>) {
  return <div className={cn("frosted rounded-glass", className)} {...props} />;
}

/**
 * A hero accent in real liquid glass. Use it a few times in the whole app, never
 * on the live board. In Chrome and Edge it draws liquid-glass-react; in Safari,
 * Firefox, with reduced transparency, and on the server's first render it is a
 * plain frosted panel.
 *
 * The library places itself absolutely and sizes itself from its content, so
 * this measures the column's real width (no scrollbar guesswork) and the
 * content's real height, and keeps both current as text wraps or the window
 * changes. The wrapper always takes the content's height, so swapping the
 * frosted panel for liquid glass after load doesn't move the page.
 */
export function GlassAccent({ children, radius = 28 }: { children: ReactNode; radius?: number }) {
  const [liquid, setLiquid] = useState(false);
  const [size, setSize] = useState<{ width: number; height: number } | null>(null);
  const wrapRef = useRef<HTMLDivElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    // The server can't know the browser: decide once, after mount.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setLiquid(canDrawLiquidGlass(navigator.userAgent) && !window.matchMedia("(prefers-reduced-transparency: reduce)").matches);
  }, []);

  useEffect(() => {
    const wrap = wrapRef.current;
    const content = contentRef.current;
    if (!wrap || !content) return;
    const measure = () => setSize({ width: wrap.clientWidth, height: content.offsetHeight });
    const observer = new ResizeObserver(measure);
    observer.observe(wrap);
    observer.observe(content);
    measure();
    return () => observer.disconnect();
  }, [liquid]);

  if (!liquid) {
    return (
      <div ref={wrapRef} className="frosted text-ink" style={{ borderRadius: radius }}>
        <div ref={contentRef}>{children}</div>
      </div>
    );
  }
  return (
    <div ref={wrapRef} className="relative w-full" style={{ height: size?.height }}>
      <LiquidGlass
        cornerRadius={radius}
        displacementScale={48}
        blurAmount={0.08}
        saturation={140}
        aberrationIntensity={1.5}
        elasticity={0}
        overLight={false}
        padding="0"
        style={{ position: "absolute", top: "50%", left: "50%", width: "100%" }}
      >
        {/* The library sets its own font (500 20px system-ui) and a text shadow on what it wraps: put ours back. */}
        <div ref={contentRef} className="font-sans text-body font-normal text-ink [text-shadow:none]" style={{ width: size?.width, lineHeight: 1.6 }}>
          {children}
        </div>
      </LiquidGlass>
    </div>
  );
}
