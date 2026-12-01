import Link from "next/link";
import type { ReactNode } from "react";
import { Tag, type TagTone } from "@/components/ds/Tag";
import type { PrepTone } from "@/lib/home/home";

// =============================================================================
// Pieces Home's sections share (design: A-Home): a box with a black band on
// top, and a tag that says where something stands.
// =============================================================================

/** A white box with a black band naming it. `link` sits at the band's right. */
export function HomeBox({ title, id, link, children, className = "" }: { title: string; id?: string; link?: { href: string; label: string }; children: ReactNode; className?: string }) {
  return (
    <section aria-labelledby={id} className={`border-2 border-sb-ink bg-white ${className}`.trim()}>
      <div className="flex items-center justify-between gap-3 bg-sb-ink px-3.5 py-2 text-sb-paper">
        <h2 id={id} className="m-0 font-sb-cond text-sm leading-none font-bold tracking-[.08em]">
          {title}
        </h2>
        {link && (
          <Link href={link.href} className="inline-flex min-h-11 items-center font-sb-mono text-[13px] font-medium text-sb-paper underline">
            {link.label}
          </Link>
        )}
      </div>
      {children}
    </section>
  );
}

const TONE: Record<PrepTone, TagTone> = { ok: "ok", warn: "warn", stop: "stamp", quiet: "muted" };

/** A prep tag. With `href` it is a link to where the thing gets fixed. */
export function PrepTag({ tone, text, href }: { tone: PrepTone; text: string; href?: string }) {
  const tag = <Tag tone={TONE[tone]}>{text}</Tag>;
  if (!href) return tag;
  return (
    <Link href={href} className="inline-flex min-h-11 items-center no-underline hover:underline">
      {tag}
    </Link>
  );
}

/** A square of a team's own colour before its name. The colour is data, so it comes in as a value. */
export function TeamSwatch({ color }: { color: string | null | undefined }) {
  return <span aria-hidden="true" className="mr-2 inline-block h-2.5 w-2.5 flex-none border border-sb-ink" style={{ backgroundColor: color ?? "transparent" }} />;
}

export const TD = "h-12 border-b border-sb-rule px-3 align-middle";
export const TH = "border-b-2 border-sb-ink px-3 py-2 text-left font-sb-mono text-xs font-semibold whitespace-nowrap";
