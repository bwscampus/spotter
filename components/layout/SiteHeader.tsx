import Link from "next/link";
import { ButtonLink } from "@/components/ds/Button";
import { APP_NAME } from "@/lib/brand";

// =============================================================================
// The header on the public website in the new look (design: SiteHeader).
// On a phone the links wrap under the name instead of hiding in a menu.
// =============================================================================

export type SiteNavKey = "home" | "how" | "demo" | "faq" | "signin";

const LINKS: ReadonlyArray<{ key: SiteNavKey; label: string; href: string }> = [
  { key: "how", label: "How it works", href: "/how-it-works" },
  { key: "demo", label: "Demo", href: "/demo" },
  // The questions are a section of the home page.
  { key: "faq", label: "FAQ", href: "/#faq" },
  { key: "signin", label: "Sign in", href: "/sign-in" },
];

export function SiteHeader({ active = null }: { /** The page being shown, or null. */ active?: SiteNavKey | null }) {
  return (
    <header className="flex-none border-b-[3px] border-sb-ink bg-sb-paper text-sb-ink">
      <div className="mx-auto flex min-h-16 max-w-[1280px] flex-wrap items-center justify-between gap-x-6 gap-y-2 px-[clamp(16px,4vw,48px)]">
        <Link
          href="/"
          aria-current={active === "home" ? "page" : undefined}
          className="py-2.5 font-sb-cond text-2xl font-bold leading-none tracking-[.01em] text-sb-ink no-underline"
        >
          {APP_NAME.toUpperCase()}
        </Link>
        <div className="flex flex-wrap items-center gap-x-[22px] gap-y-1.5">
          <nav aria-label="Main" className="flex flex-wrap items-center gap-x-[18px] gap-y-1 whitespace-nowrap">
            {LINKS.map((link) => {
              const current = link.key === active;
              return (
                <Link
                  key={link.key}
                  href={link.href}
                  aria-current={current ? "page" : undefined}
                  className={`inline-flex min-h-11 items-center border-b-[3px] text-[15px] text-sb-ink no-underline ${current ? "border-sb-stamp font-bold" : "border-transparent font-medium"}`}
                >
                  {link.label}
                </Link>
              );
            })}
          </nav>
          <ButtonLink variant="primary" href="/sign-up" className="px-4">
            Try it free
          </ButtonLink>
        </div>
      </div>
    </header>
  );
}
