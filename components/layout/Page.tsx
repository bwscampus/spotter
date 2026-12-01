import type { ReactNode } from "react";
import { OfflineBanner } from "@/components/ds/OfflineBanner";
import { AppHeader, type AppNavKey } from "./AppHeader";
import { SiteFooter } from "./SiteFooter";
import { SiteHeader, type SiteNavKey } from "./SiteHeader";

// =============================================================================
// The two page frames of the new look:
//
//   AppPage   signed-in pages: the app header, then a toolbar, then the page.
//   SitePage  public pages: the site header, the page, then the footer.
//
// Both put the page inside the .sb wrapper (app/globals.css), which is what
// turns on the new fonts, colours, focus ring and reduced-motion rule.
// =============================================================================

const MAIN_ID = "main";

/** The first thing Tab reaches: a link that jumps past the header. Hidden until it has focus. */
function SkipLink() {
  return (
    <a
      href={`#${MAIN_ID}`}
      className="sr-only focus:not-sr-only focus:absolute focus:top-2 focus:left-2 focus:z-50 focus:bg-white focus:px-3 focus:py-2 focus:text-sb-ink"
    >
      Skip to the page
    </a>
  );
}

export function AppPage({
  active = null,
  showNew = true,
  userName = null,
  toolbar,
  children,
}: {
  active?: AppNavKey | null;
  showNew?: boolean;
  userName?: string | null;
  /** A <PageToolbar>, with the page's title and actions. */
  toolbar?: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="sb relative flex min-h-screen flex-col bg-sb-paper">
      <SkipLink />
      <AppHeader active={active} showNew={showNew} userName={userName} />
      <OfflineBanner />
      {toolbar}
      <main id={MAIN_ID} className="flex-1">
        {children}
      </main>
    </div>
  );
}

export function SitePage({ active = null, children }: { active?: SiteNavKey | null; children: ReactNode }) {
  return (
    <div className="sb relative flex min-h-screen flex-col bg-sb-paper">
      <SkipLink />
      <SiteHeader active={active} />
      <main id={MAIN_ID} className="flex-1">
        {children}
      </main>
      <SiteFooter />
    </div>
  );
}
