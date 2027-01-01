import Link from "next/link";
import type { ReactNode } from "react";
import { InstagramMark } from "@/components/ds/InstagramMark";
import { APP_NAME, SOCIAL_LINKS } from "@/lib/brand";
import { FOOTER_LINKS, HOME_PATH } from "@/lib/nav";
import { cn } from "@/lib/utils";

/**
 * The top bar of every signed-in screen: a floating glass bar with the name,
 * the tabs, and the actions on the right. It sits at the top of the page and
 * scrolls away with it, never following the page down (Jed, Dec 1). On a
 * phone it takes two rows: the name and the actions, then the tabs (Jed, Dec 2).
 */
export function TopBar({ tabs, actions, className }: { tabs: ReactNode; actions: ReactNode; className?: string }) {
  return (
    <header className={cn("relative z-20 px-gutter pt-5", className)}>
      <div className="frosted mx-auto flex min-h-[72px] max-w-[1120px] items-center gap-10 max-lg:gap-6 rounded-pill pr-3 pl-8 max-md:flex-wrap max-md:gap-x-4 max-md:gap-y-0 max-md:rounded-glass max-md:py-2 max-md:pl-6">
        <Link href={HOME_PATH} className="text-title font-medium tracking-[-0.01em] text-ink">
          {APP_NAME}
        </Link>
        <div className="max-md:order-last max-md:w-full">{tabs}</div>
        <div className="ml-auto flex items-center gap-3">{actions}</div>
      </div>
    </header>
  );
}

/**
 * The bottom bar: one thin line on every screen except the live board (SPEC, Bottom Bar). 44px tall: 9/13 of the first version (Jed, Dec 2).
 * `nameHref`: where the name goes. Home, or the front page for a visitor (Jed, Dec 30; components/shell/SessionBottomBar.tsx).
 */
export function BottomBar({ nameHref = HOME_PATH }: { nameHref?: string }) {
  return (
    <footer className="border-t border-rule/70">
      <div className="mx-auto flex min-h-11 max-w-[1120px] flex-wrap items-center gap-x-8 gap-y-1 px-gutter py-1.5 text-slate">
        <Link href={nameHref} className="font-medium text-ink">
          {APP_NAME}
        </Link>
        {/* On a phone the line can't fit at 18px: the links take the first row, the name and the year the second. */}
        <nav aria-label="Site" className="max-md:order-first max-md:w-full">
          <ul className="flex gap-x-8 max-md:justify-between max-md:gap-x-4">
            {FOOTER_LINKS.map((l) => (
              <li key={l.href}>
                <Link href={l.href} className="hover:text-ink">
                  {l.label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
        {/* The social links' spot: kept as space even with none (Dec 1); Instagram is in (Dec 11). */}
        <div
          data-slot="social"
          className={cn("flex min-w-40 gap-x-6", SOCIAL_LINKS.length === 0 && "max-md:hidden")}
          aria-hidden={SOCIAL_LINKS.length === 0 || undefined}
        >
          {SOCIAL_LINKS.map((s) => (
            <a
              key={s.href}
              href={s.href}
              className="group flex items-center hover:text-ink"
              target="_blank"
              rel="noopener noreferrer"
              aria-label={s.label}
              title={s.label}
            >
              {s.label === "Instagram" ? <InstagramMark className="size-6" /> : s.label}
            </a>
          ))}
        </div>
        {/* SPEC: "[Product Name] 2026 (when incorporated, copyrighted, this will change)". */}
        <span className="ml-auto">{APP_NAME} 2026</span>
      </div>
    </footer>
  );
}
