import Link from "next/link";
import type { ReactNode } from "react";
import { APP_NAME } from "@/lib/brand";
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
        <Link href="/" className="text-title font-medium tracking-[-0.01em] text-ink">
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
  const links = [
    { label: "Privacy", href: "/privacy" },
    { label: "Terms", href: "/terms" },
    { label: "Contact", href: "/contact" },
    { label: "About", href: "/about" },
  ];
  return (
    <footer className="border-t border-rule/70">
      <div className="mx-auto flex min-h-16 max-w-[1120px] flex-wrap items-center gap-x-8 gap-y-2 px-gutter py-3 text-slate">
        <span className="font-medium text-ink">{APP_NAME}</span>
        {links.map((l) => (
          <Link key={l.href} href={l.href} className="hover:text-ink">
            {l.label}
          </Link>
        ))}
        {/* SPEC: "[Product Name] 2026 (when incorporated, copyrighted, this will change)". */}
        <span className="ml-auto">{APP_NAME} 2026</span>
      </div>
    </footer>
  );
}
