import Link from "next/link";
import type { ReactNode } from "react";
import { SitePage } from "@/components/layout/Page";
import { Kicker } from "../parts";
import { LegalContents } from "./LegalContents";

// =============================================================================
// The one frame both legal pages use (design: W-Legal): a title, a list of
// sections that stays in view, and the sections themselves.
//
// The words are in privacyText.tsx and termsText.tsx. Everything they say
// about what is stored, and where, must match what the code does: change the
// code and the page together. Facts nobody has given yet (the legal name, the
// address, dates) stay as [PLACEHOLDER], and a lawyer has not read either page.
// =============================================================================

export interface LegalSection {
  title: string;
  /** Paragraphs, then an optional list. */
  body: ReactNode[];
  list?: ReactNode[];
}

/** A line of the short version at the top of the privacy policy. */
export type ShortLine = [label: string, text: string];

const sectionId = (index: number) => `s${index + 1}`;

export function LegalPage({
  kicker,
  title,
  lede,
  sections,
  short,
  other,
  signedIn,
}: {
  /** Someone with an account is reading it. */
  signedIn: boolean;
  kicker: string;
  title: string;
  lede: string;
  sections: readonly LegalSection[];
  short?: readonly ShortLine[];
  /** The other legal page, linked under the contents. */
  other: { href: string; label: string };
}) {
  const contents = sections.map((section, index) => ({ id: sectionId(index), label: `${index + 1}. ${section.title}` }));
  return (
    <SitePage stickyHeader signedIn={signedIn}>
      <div className="mx-auto box-border w-full max-w-[1180px] px-[clamp(16px,4vw,48px)] pt-[clamp(32px,5vw,64px)] pb-[clamp(56px,6vw,88px)]">
        <div className="border-b-[3px] border-sb-ink pb-5">
          <Kicker>{kicker}</Kicker>
          <h1 className="mt-2 mb-0 font-sb-cond text-[clamp(40px,5vw,64px)] leading-none font-bold">{title}</h1>
          <p className="mt-3 mb-0 max-w-[720px] text-lg leading-[1.55] text-sb-ink-2">{lede}</p>
          <p className="mt-3 mb-0 font-sb-mono text-sm font-medium">Effective [PLACEHOLDER: date] · Last updated [PLACEHOLDER: date]</p>
        </div>
        <div className="mt-2 flex flex-wrap items-start gap-x-[clamp(32px,5vw,64px)] gap-y-6">
          <LegalContents items={contents} other={other} />
          <article className="max-w-[720px] min-w-0 flex-[1_1_min(560px,100%)]">
            {short && (
              <div className="mt-6 border-2 border-sb-ink bg-white">
                <h2 className="m-0 bg-sb-ink px-3.5 py-2 font-sb-cond text-sm font-bold tracking-[.08em] text-sb-paper">THE SHORT VERSION</h2>
                <dl className="m-0 text-base">
                  {short.map(([label, text]) => (
                    <div key={label} className="grid grid-cols-[minmax(96px,150px)_1fr] gap-3 border-b border-sb-rule px-3.5 py-2.5 last:border-b-0">
                      <dt className="pt-[3px] font-sb-mono text-[13px] font-semibold">{label}</dt>
                      <dd className="m-0">{text}</dd>
                    </div>
                  ))}
                </dl>
              </div>
            )}
            {sections.map((section, index) => (
              <section key={section.title} id={sectionId(index)} className="scroll-mt-[84px] border-b border-sb-rule pb-[22px] text-[17px] leading-[1.65]">
                <h2 className="m-0 pt-7 font-sb-cond text-[26px] leading-[1.15] font-bold">
                  {index + 1}. {section.title}
                </h2>
                {section.body.map((paragraph, at) => (
                  <p key={at} className="mt-2.5 mb-0">
                    {paragraph}
                  </p>
                ))}
                {section.list && (
                  <ul className="mt-2.5 mb-0 list-disc pl-[22px]">
                    {section.list.map((item, at) => (
                      <li key={at}>{item}</li>
                    ))}
                  </ul>
                )}
              </section>
            ))}
            <p className="mt-7 mb-0 font-sb-mono text-sm leading-[1.6] font-medium text-sb-ink-3">
              [PLACEHOLDER: LEGAL REVIEW] A lawyer has not reviewed this page yet. Questions:{" "}
              <Link href="/contact" className="text-sb-ink underline hover:text-sb-stamp">
                contact us
              </Link>
              .
            </p>
          </article>
        </div>
      </div>
    </SitePage>
  );
}
