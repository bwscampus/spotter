"use client";

import { motion } from "motion/react";
import type { ReactNode } from "react";
import { MotionRoot } from "@/components/ds/MotionRoot";
import { cn } from "@/lib/utils";

// A section's content rises gently into place the first time it scrolls into
// view (Jed's demo: no zoom, nothing showy). MotionRoot honours reduced motion.
// Without scripting it shows at once (landing.css, .lp-reveal).

export function Reveal({ children, className, id, labelledBy }: { children: ReactNode; className?: string; id?: string; labelledBy?: string }) {
  return (
    <MotionRoot>
      <motion.section
        id={id}
        aria-labelledby={labelledBy}
        className={cn("lp-reveal mx-auto w-full max-w-[1160px] px-gutter", className)}
        initial={{ opacity: 0, y: 22 }}
        whileInView={{ opacity: 1, y: 0 }}
        viewport={{ once: true, margin: "0px 0px -15% 0px" }}
        transition={{ duration: 0.8, ease: [0.25, 0.46, 0.45, 0.94] }}
      >
        {children}
      </motion.section>
    </MotionRoot>
  );
}
