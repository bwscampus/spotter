"use client";

import { useState, useSyncExternalStore } from "react";
import { Button, ButtonLink } from "@/components/ds/Button";
import { CopyByHand } from "@/components/ds/CopyByHand";
import { APP_NAME } from "@/lib/brand";
import { reminderIcs, reminderLabel } from "@/lib/calendar";

const noSubscribe = () => () => {};

/**
 * The phone's page after signing in (Jed, Dec 2; SPEC research, phone-to-laptop
 * handoff): the emailed link, Copy link, a calendar reminder, and a way to
 * look around on the phone. `pageUrl` is the plain address of where they left
 * off: never a sign-in link, so none lands in a text or a synced calendar.
 */
export function ContinueOnLaptop({
  email,
  pageUrl,
  lookAroundHref,
  emailFailed = false,
}: {
  email: string;
  pageUrl: string;
  lookAroundHref: string;
  /** The laptop email didn't send: say so, and lean on Copy link. */
  emailFailed?: boolean;
}) {
  const [copied, setCopied] = useState<"yes" | "failed" | null>(null);
  // The phone's own clock decides "tonight" or "tomorrow"; before the page runs on the phone, the plain words.
  const label = useSyncExternalStore(
    noSubscribe,
    () => reminderLabel(new Date()),
    () => "Remind me at 7 pm",
  );

  async function copy() {
    try {
      await navigator.clipboard.writeText(pageUrl);
      setCopied("yes");
    } catch {
      setCopied("failed");
    }
  }

  function remind() {
    const now = new Date();
    const ics = reminderIcs(now, pageUrl, `${now.getTime()}-reminder@statcast`);
    const url = URL.createObjectURL(new Blob([ics], { type: "text/calendar;charset=utf-8" }));
    const a = Object.assign(document.createElement("a"), { href: url, download: "statcast-reminder.ics" });
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
  }

  return (
    <div className="w-full max-w-[440px]">
      <h1 className="text-heading font-light">Continue on your laptop</h1>
      {emailFailed ? (
        <p role="alert" className="mt-4 text-lead text-danger">
          The email to {email} didn&rsquo;t send. Copy the link instead, and open it on your laptop.
        </p>
      ) : (
        <>
          <p className="mt-4 text-lead text-slate">We emailed a link to</p>
          <p className="mt-1 text-lead font-medium [overflow-wrap:anywhere] text-ink">{email}</p>
          <p className="mt-4 text-lead text-slate">Open it on your laptop to pick up where you left off. {APP_NAME} works best in Chrome or Edge.</p>
        </>
      )}
      <div className="mt-10 flex flex-col gap-3">
        <Button className="w-full" onClick={copy}>
          {copied === "yes" ? "Link copied" : "Copy link"}
        </Button>
        <Button variant="glass" className="w-full" onClick={remind}>
          {label}
        </Button>
      </div>
      <p className="mt-3 min-h-[1.6em] text-slate" aria-live="polite">
        {copied === "yes" ? "Paste it into a text or a note to yourself." : copied === "failed" ? <CopyByHand url={pageUrl} /> : ""}
      </p>
      <ButtonLink href={lookAroundHref} variant="quiet" className="mt-4 -ml-3">
        Look around on this phone
      </ButtonLink>
    </div>
  );
}
