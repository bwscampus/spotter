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
    <div data-new-look="" className="sb relative flex min-h-screen flex-col bg-sb-paper">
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

export function SitePage({
  active = null,
  stickyHeader = false,
  signedIn = false,
  children,
}: {
  active?: SiteNavKey | null;
  /** Someone with an account is reading this page (the page reads that itself, with getViewerId). */
  signedIn?: boolean;
  /** Long pages (Home, How it works, the legal pages) keep the header in view while they scroll. */
  stickyHeader?: boolean;
  children: ReactNode;
}) {
  return (
    <div data-new-look="" className="sb relative flex min-h-screen flex-col bg-sb-paper">
      <SkipLink />
      {stickyHeader ? (
        <div className="sticky top-0 z-30">
          <SiteHeader active={active} signedIn={signedIn} />
        </div>
      ) : (
        <SiteHeader active={active} signedIn={signedIn} />
      )}
      <main id={MAIN_ID} className="flex-1">
        {children}
      </main>
      <SiteFooter />
    </div>
  );
}
