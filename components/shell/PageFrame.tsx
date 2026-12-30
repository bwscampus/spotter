import type { ReactNode } from "react";
import { BottomBar } from "@/components/ds/Chrome";

/**
 * The frame around a page: the header (when there is one), the page, and the
 * bottom bar, which sits at the bottom of the window on a short page. Jed,
 * Dec 1: the header is always there unless you are signed out or in a live
 * game. `footer`: a page a visitor can open passes a bottom bar whose name goes
 * to the front page (SessionBottomBar). The live board doesn't use this frame: it has neither bar (SPEC, Bottom Bar).
 */
export function PageFrame({ header, footer = <BottomBar />, children }: { header?: ReactNode; footer?: ReactNode; children: ReactNode }) {
  return (
    <div className="bg-booth flex min-h-screen flex-col">
      {header}
      {children}
      {footer}
    </div>
  );
}
