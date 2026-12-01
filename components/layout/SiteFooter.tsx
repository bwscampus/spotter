import Link from "next/link";
import { APP_NAME } from "@/lib/brand";

// =============================================================================
// The footer on the public website in the new look (design: SiteFooter).
// The copyright holder stays a [PLACEHOLDER] until Jed gives the legal name.
// =============================================================================

const LINKS = [
  { label: "Privacy", href: "/privacy" },
  { label: "Terms", href: "/terms" },
  { label: "Contact", href: "/contact" },
];

export function SiteFooter() {
  return (
    <footer className="flex-none border-t-[3px] border-sb-ink bg-sb-paper font-sb-mono text-sm text-sb-ink-2">
      <div className="mx-auto flex max-w-[1280px] flex-wrap items-center justify-between gap-x-7 gap-y-3 px-[clamp(16px,4vw,48px)] py-5">
        <span className="font-sb-cond text-lg font-bold text-sb-ink">{APP_NAME.toUpperCase()}</span>
        <nav aria-label="Footer" className="flex flex-wrap gap-x-[22px] gap-y-1">
          {LINKS.map((link) => (
            <Link key={link.href} href={link.href} className="inline-flex min-h-11 items-center text-sb-ink underline hover:text-sb-stamp">
              {link.label}
            </Link>
          ))}
        </nav>
        <span>Built in the booth · © 2026 [PLACEHOLDER: name]</span>
      </div>
    </footer>
  );
}
