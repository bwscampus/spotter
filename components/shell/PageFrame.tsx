import type { ReactNode } from "react";
import { BottomBar } from "@/components/ds/Chrome";
import { AppHeader } from "./AppHeader";

/**
 * The frame around a page: the header (when shown), the page, and the bottom
 * bar, which sits at the bottom of the window on a short page. Jed, Dec 1: the
 * header is always there unless you are signed out or in a live game. The live
 * board doesn't use this frame: it has neither bar (SPEC, Bottom Bar).
 */
export function PageFrame({ header, children }: { header: boolean; children: ReactNode }) {
  return (
    <div className="bg-booth flex min-h-screen flex-col">
      {header ? <AppHeader /> : null}
      {children}
      <BottomBar />
    </div>
  );
}
