import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import { ContactForm } from "@/components/site/ContactForm";
import { contactAddress, REPLY_TIME } from "@/lib/site";

export const metadata: Metadata = { title: "Contact" };

// The inbox comes from the server's environment (EMAIL_REPLY_TO), read per request.
async function Inbox() {
  await connection();
  const address = contactAddress();
  if (!address) return null;
  return (
    <p className="mt-3 text-slate">
      Or email{" "}
      <a href={`mailto:${address}`} className="text-azure underline underline-offset-2 hover:text-azure-hover">
        {address}
      </a>
      .
    </p>
  );
}

/** Contact (Claude's call, Dec 6; Jed delegated): a short form to StatCast's inbox, and the address itself. */
export default function ContactPage() {
  return (
    <main className="mx-auto w-full max-w-[1120px] flex-1 px-gutter pt-block pb-block">
      <div className="grid gap-x-14 gap-y-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)]">
        <div>
          <h1 className="text-hero font-light text-balance">Contact</h1>
          <p className="mt-2 max-w-[44ch] text-lead text-slate">
            A question before a game, something that broke, a name to take out, or an idea. A real person reads every message and answers, {REPLY_TIME}.
          </p>
          <Suspense fallback={null}>
            <Inbox />
          </Suspense>
        </div>
        <div className="max-w-[640px]">
          <ContactForm replyTime={REPLY_TIME} />
        </div>
      </div>
    </main>
  );
}
