import type { Metadata } from "next";
import Link from "next/link";
import { SitePage } from "@/components/layout/Page";
import { ContactForm } from "@/components/site/ContactForm";
import { Kicker } from "@/components/site/parts";
import { getViewerId } from "@/lib/auth/viewer";
import { APP_NAME } from "@/lib/brand";
import { CONTACT_EMAIL, CONTACT_MAILTO } from "@/lib/ui/site";

export const metadata: Metadata = {
  title: "Contact",
  description: `How to reach a person about ${APP_NAME}.`,
};

const ROW = "grid grid-cols-[110px_1fr] gap-3 border-b border-sb-ink py-3";
const LABEL = "pt-[3px] font-sb-mono text-[13px] font-semibold";

/** /contact (design: W-Contact). The form emails us; nothing typed here is stored. */
export default async function Contact() {
  return (
    <SitePage signedIn={(await getViewerId()) !== null}>
      <div className="mx-auto box-border flex w-full max-w-[1180px] flex-wrap items-start gap-x-[clamp(32px,6vw,96px)] gap-y-9 px-[clamp(16px,4vw,48px)] py-[clamp(32px,5vw,72px)]">
        <div className="min-w-0 flex-[1_1_340px]">
          <Kicker>CONTACT</Kicker>
          <h1 className="mt-2 mb-0 font-sb-cond text-[clamp(40px,5vw,64px)] leading-none font-bold">Talk to the person who built it.</h1>
          <p className="mt-3.5 mb-0 text-lg leading-[1.55] text-sb-ink-2">
            I read every message. Expect a reply within [PLACEHOLDER: response time]. If a game is about to start and something&apos;s broken, say so in
            your first line.
          </p>
          <dl className="mt-6 mb-0 border-t-[3px] border-sb-ink text-base">
            <div className={ROW}>
              <dt className={LABEL}>EMAIL</dt>
              <dd className="m-0 break-all">
                <a href={CONTACT_MAILTO} className="text-sb-ink underline hover:text-sb-stamp">
                  {CONTACT_EMAIL}
                </a>
              </dd>
            </div>
            <div className={ROW}>
              <dt className={LABEL}>PRIVACY</dt>
              <dd className="m-0">
                The same address.{" "}
                <Link href="/privacy" className="text-sb-ink underline hover:text-sb-stamp">
                  Privacy policy
                </Link>
              </dd>
            </div>
            <div className={ROW}>
              <dt className={LABEL}>WRONG FACT</dt>
              {/* Build phase 9 adds "Wrong fact?" to the recap; this line then says to use it, as the design does. */}
              <dd className="m-0">Send the team, the player and what was wrong. We fix the fact, and tell you when it&apos;s fixed.</dd>
            </div>
          </dl>
        </div>
        <ContactForm fallbackEmail={CONTACT_EMAIL} />
      </div>
    </SitePage>
  );
}
