import Link from "next/link";
import type { ReactNode } from "react";
import { ButtonLink } from "@/components/ds/Button";
import { DEMO_HREF, signUpHref, type SignUpSource } from "@/lib/site/links";

// =============================================================================
// Small pieces the public website's pages share.
// =============================================================================

/** The page's content column: 1280px at most, with side room that grows with the screen. */
export function SiteColumn({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <div className={`mx-auto box-border w-full max-w-[1280px] px-[clamp(16px,4vw,48px)] ${className}`.trim()}>{children}</div>;
}

/** The small red line of mono capitals above a heading. */
export function Kicker({ children }: { children: ReactNode }) {
  return <div className="font-sb-mono text-[13px] font-semibold text-sb-stamp">{children}</div>;
}

/** A section's heading. */
export function SectionTitle({ children, id }: { children: ReactNode; id?: string }) {
  return (
    <h2 id={id} className="m-0 font-sb-cond text-[clamp(34px,3.8vw,52px)] leading-[1.02] font-bold">
      {children}
    </h2>
  );
}

/** The black band that heads a table or a grid on the website, a little bigger than the app's. */
export function SiteBand({ left, right }: { left: ReactNode; right?: ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-4 bg-sb-ink px-3.5 py-[9px] font-sb-cond text-[15px] leading-none font-bold tracking-[.08em] text-sb-paper">
      <span>{left}</span>
      {right !== undefined && <span>{right}</span>}
    </div>
  );
}

/**
 * The two calls to action every page ends on: "Try it free" (sign up) and
 * "See it work" (the demo). `onInk`: they sit on a black panel.
 */
export function CtaPair({ from, onInk = false, stacked = false }: { from: SignUpSource; onInk?: boolean; stacked?: boolean }) {
  return (
    <div className={`flex gap-x-[22px] gap-y-3 ${stacked ? "flex-col items-start" : "flex-wrap items-center"}`}>
      <ButtonLink variant="primary" href={signUpHref(from)} className="min-h-12 px-[22px] text-base">
        Try it free
      </ButtonLink>
      <Link
        href={DEMO_HREF}
        className={`inline-flex min-h-11 items-center text-base font-medium underline ${onInk ? "text-sb-paper" : "text-sb-ink hover:text-sb-stamp"}`}
      >
        See it work
      </Link>
    </div>
  );
}

/** The black panel a page closes on. */
export function ClosingPanel({ title, line, from }: { title: string; line: string; from: SignUpSource }) {
  return (
    <div data-rise="" className="flex flex-wrap items-end justify-between gap-x-10 gap-y-6 bg-sb-ink p-[clamp(32px,5vw,60px)] text-sb-paper">
      <div className="min-w-0 flex-[1_1_440px]">
        <h2 className="m-0 font-sb-cond text-[clamp(36px,4.4vw,60px)] leading-[.98] font-bold">{title}</h2>
        <p className="mt-3 mb-0 text-[19px] leading-normal">{line}</p>
      </div>
      <CtaPair from={from} onInk stacked />
    </div>
  );
}
