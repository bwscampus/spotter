import Link from "next/link";
import type { ReactNode } from "react";
import { LEGAL_UPDATED } from "@/lib/legal/keep";

// =============================================================================
// The frame Privacy and Terms share: the title and date, the sections' list
// beside the text on a wide screen, an optional short version, the sections.
//
// The words are in components/site/legal/. Everything they say about what is
// kept, where and for how long must match the code: change both in the same
// pull request. A lawyer hasn't read either page yet (SECURITY-GAPS PRIV-1).
// =============================================================================

export interface LegalSection {
  id: string;
  title: string;
  /** Paragraphs, then an optional list. */
  body: ReactNode[];
  list?: ReactNode[];
}

export const LEGAL_LINK = "text-azure underline underline-offset-2 hover:text-azure-hover";

export function LegalPage({
  title,
  lede,
  sections,
  short,
  other,
}: {
  title: string;
  lede: string;
  sections: readonly LegalSection[];
  /** "The short version": a few lines that sum the page up. */
  short?: readonly [label: string, text: string][];
  other: { href: string; label: string };
}) {
  return (
    <main className="mx-auto w-full max-w-[1120px] flex-1 px-gutter pt-block pb-block">
      <h1 className="text-hero font-light text-balance">{title}</h1>
      <p className="mt-2 max-w-[640px] text-lead text-slate">{lede}</p>
      <p className="mt-2 text-slate">Last updated {LEGAL_UPDATED}</p>

      <div className="mt-8 grid gap-x-14 gap-y-8 lg:grid-cols-[220px_minmax(0,1fr)]">
        <nav aria-label={`${title} sections`} className="lg:sticky lg:top-6 lg:self-start">
          <ol className="flex flex-col">
            {sections.map((section) => (
              <li key={section.id}>
                <a href={`#${section.id}`} className="flex min-h-10 items-center text-slate hover:text-azure">
                  {section.title}
                </a>
              </li>
            ))}
          </ol>
          <Link href={other.href} className={`mt-4 inline-flex min-h-10 items-center ${LEGAL_LINK}`}>
            {other.label}
          </Link>
        </nav>

        <article className="max-w-[68ch] min-w-0">
          {short ? (
            <section aria-labelledby="short-version" className="rounded-tile border border-rule bg-surface px-6 py-5">
              <h2 id="short-version" className="text-title font-light">
                The short version
              </h2>
              <dl className="mt-2">
                {short.map(([label, text]) => (
                  <div key={label} className="grid gap-x-6 gap-y-1 border-b border-rule py-3 last:border-b-0 sm:grid-cols-[150px_1fr]">
                    <dt className="font-medium">{label}</dt>
                    <dd>{text}</dd>
                  </div>
                ))}
              </dl>
            </section>
          ) : null}
          {sections.map((section) => (
            <section
              key={section.id}
              id={section.id}
              aria-labelledby={`${section.id}-title`}
              className="scroll-mt-6 border-b border-rule pt-8 pb-6 leading-relaxed"
            >
              <h2 id={`${section.id}-title`} className="text-title font-light">
                {section.title}
              </h2>
              {section.body.map((paragraph, at) => (
                <p key={at} className="mt-3">
                  {paragraph}
                </p>
              ))}
              {section.list ? (
                <ul className="mt-3 flex list-disc flex-col gap-2 pl-6">
                  {section.list.map((item, at) => (
                    <li key={at}>{item}</li>
                  ))}
                </ul>
              ) : null}
            </section>
          ))}
        </article>
      </div>
    </main>
  );
}
