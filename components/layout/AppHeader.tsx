import Link from "next/link";
import { ButtonLink } from "@/components/ds/Button";
import { APP_NAME } from "@/lib/brand";
import { initialsFor } from "@/lib/ui/initials";

// =============================================================================
// The header on every signed-in page in the new look (design: AppHeader).
// The name, four places to go, "New game", and the account square.
// The current place is bold with a red line under it.
// =============================================================================

export type AppNavKey = "home" | "teams" | "games" | "settings";

const NAV: ReadonlyArray<{ key: AppNavKey; label: string; href: string }> = [
  { key: "home", label: "Home", href: "/home" },
  { key: "teams", label: "Teams", href: "/teams" },
  { key: "games", label: "Games", href: "/games" },
  { key: "settings", label: "Settings", href: "/settings" },
];

export function AppHeader({
  active = null,
  showNew = true,
  userName = null,
}: {
  /** Which place this page belongs to, or null for a page under none of them. */
  active?: AppNavKey | null;
  /** False on the New game page itself, where the button would go nowhere. */
  showNew?: boolean;
  /** The signed-in person's name, for the account square. */
  userName?: string | null;
}) {
  return (
    <header className="flex h-[60px] flex-none items-stretch gap-7 border-b-2 border-sb-ink bg-white px-7 text-sb-ink">
      <Link href="/home" className="flex min-h-11 items-center self-center font-sb-cond text-[22px] font-bold leading-none tracking-[.01em] text-sb-ink no-underline">
        {APP_NAME.toUpperCase()}
      </Link>
      <nav aria-label="App" className="flex items-stretch">
        {NAV.map((item) => {
          const current = item.key === active;
          return (
            <Link
              key={item.key}
              href={item.href}
              aria-current={current ? "page" : undefined}
              // -mb-0.5 lets the red line sit on top of the header's own bottom border.
              className={`-mb-0.5 flex items-center border-b-[3px] px-3.5 text-[15px] text-sb-ink no-underline ${current ? "border-sb-stamp font-bold" : "border-transparent font-medium"}`}
            >
              {item.label}
            </Link>
          );
        })}
      </nav>
      <span className="flex-1" />
      {showNew && (
        <ButtonLink variant="primary" href="/games/new" className="self-center px-4">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="square" aria-hidden="true">
            <path d="M12 5v14M5 12h14" />
          </svg>
          New game
        </ButtonLink>
      )}
      <Link
        href="/settings"
        aria-label={`Account: ${userName?.trim() || "your settings"}`}
        className="grid h-11 w-11 flex-none place-items-center self-center border border-sb-ink bg-sb-paper font-sb-mono text-sm font-semibold text-sb-ink no-underline"
      >
        {initialsFor(userName)}
      </Link>
    </header>
  );
}
