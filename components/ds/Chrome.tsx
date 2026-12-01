import Link from "next/link";
import type { ReactNode } from "react";
import { APP_NAME, SOCIAL_LINKS } from "@/lib/brand";
import { FOOTER_LINKS, HOME_PATH } from "@/lib/nav";
import { cn } from "@/lib/utils";

/**
 * The top bar of every signed-in screen: a floating glass bar with the name,
 * the tabs, and the actions on the right. It stays at the top while the page
 * scrolls under it.
 */
export function TopBar({ tabs, actions, className }: { tabs: ReactNode; actions: ReactNode; className?: string }) {
  return (
    <header className={cn("sticky top-5 z-20 px-gutter", className)}>
      <div className="frosted mx-auto flex min-h-[72px] max-w-[1120px] items-center gap-10 rounded-pill pr-3 pl-8">
        <Link href={HOME_PATH} className="text-title font-medium tracking-[-0.01em] text-ink">
          {APP_NAME}
        </Link>
        {tabs}
        <div className="ml-auto flex items-center gap-3">{actions}</div>
      </div>
    </header>
  );
}

/** The bottom bar: one line on every screen except the live board (SPEC, Bottom Bar). */
export function BottomBar() {
  return (
    <footer className="border-t border-rule/70">
      <div className="mx-auto flex min-h-16 max-w-[1120px] flex-wrap items-center gap-x-8 gap-y-2 px-gutter py-3 text-slate">
        <Link href={HOME_PATH} className="font-medium text-ink">
          {APP_NAME}
        </Link>
        <nav aria-label="Site">
          <ul className="flex gap-x-8">
            {FOOTER_LINKS.map((l) => (
              <li key={l.href}>
                <Link href={l.href} className="hover:text-ink">
                  {l.label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
        {/* The social links' spot: kept as space until Jed sends them (Dec 1). */}
        <div data-slot="social" className="flex min-w-40 gap-x-6" aria-hidden={SOCIAL_LINKS.length === 0 || undefined}>
          {SOCIAL_LINKS.map((s) => (
            <a key={s.href} href={s.href} className="hover:text-ink" target="_blank" rel="noopener noreferrer">
              {s.label}
            </a>
          ))}
        </div>
        {/* SPEC: "[Product Name] 2026 (when incorporated, copyrighted, this will change)". */}
        <span className="ml-auto">{APP_NAME} 2026</span>
      </div>
    </footer>
  );
}
