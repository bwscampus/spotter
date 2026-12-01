"use client";

import LiquidGlass from "liquid-glass-react";
import { useEffect, useState, type HTMLAttributes, type ReactNode } from "react";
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
 * plain frosted panel. `height` reserves its space, because the library places
 * itself absolutely; `contentWidth` is how wide the content inside is.
 */
export function GlassAccent({ children, height, contentWidth, radius = 28 }: { children: ReactNode; height: number; contentWidth: string; radius?: number }) {
  const [liquid, setLiquid] = useState(false);
  useEffect(() => {
    // The server can't know the browser: decide once, after mount.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setLiquid(canDrawLiquidGlass(navigator.userAgent) && !window.matchMedia("(prefers-reduced-transparency: reduce)").matches);
  }, []);

  if (!liquid) {
    return (
      <div className="frosted text-ink" style={{ borderRadius: radius }}>
        {children}
      </div>
    );
  }
  return (
    <div className="relative w-full" style={{ height }}>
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
        <div className={cn("font-sans text-body font-normal text-ink [text-shadow:none]")} style={{ width: contentWidth, lineHeight: 1.6 }}>
          {children}
        </div>
      </LiquidGlass>
    </div>
  );
}
