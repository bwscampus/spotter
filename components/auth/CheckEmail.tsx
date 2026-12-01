"use client";

import Link from "next/link";
import { useState, useSyncExternalStore } from "react";
import { api } from "@/lib/apiClient";
import { clock, LINK_LASTS, readSentLink, RESEND_WAIT_SECONDS, type SentLink } from "@/lib/auth/checkEmail";
import { FORGOT_PATH } from "@/lib/auth/paths";
import { HOME_PATH } from "@/lib/ui/nav";
import { CONTACT_EMAIL, CONTACT_MAILTO } from "@/lib/ui/site";
import { AuthAlert } from "./AuthCard";
import { useCountdown } from "./fields";

// =============================================================================
// Check your email (design: W-Check). Shown after Create account (a link to
// confirm the address, good for 24 hours) and after Forgot password (a link to
// set a new one, good for 30 minutes). Each says its own time.
//
// Which address and which kind come from this tab's storage
// (lib/auth/checkEmail.ts), never from the address bar.
// =============================================================================

const LINK = "text-sb-ink underline hover:text-sb-stamp";

// Storage is read through a store, so the server draws "no address yet" and the browser fills it in with no mismatch.
const subscribe = () => () => undefined;
let cached: { raw: string | null; link: SentLink | null } = { raw: null, link: null };
function snapshot(): SentLink | null {
  const link = readSentLink();
  const raw = link ? `${link.kind}:${link.email}` : null;
  if (raw !== cached.raw) cached = { raw, link };
  return cached.link;
}

export function CheckEmail({ next = null }: { /** A booth invite to go on to, for a new account. */ next?: string | null }) {
  const sent = useSyncExternalStore(subscribe, snapshot, () => null);
  const [waitUntil, setWaitUntil] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [trouble, setTrouble] = useState<string | null>(null);
  const waiting = useCountdown(waitUntil);
  const kind = sent?.kind ?? "reset";

  async function resend() {
    if (busy) return;
    setBusy(true);
    setTrouble(null);
    // A new account is signed in already, so its link is asked for by the session. A reset names the address again.
    const result =
      kind === "confirm"
        ? await api<{ ok: true }>("POST", "/api/auth/resend-verification")
        : await api<{ ok: true }>("POST", "/api/auth/forgot-password", { email: sent?.email ?? "" });
    setBusy(false);
    if (result.ok) setWaitUntil(Date.now() + RESEND_WAIT_SECONDS * 1000);
    // Not signed in. The same words whatever the reason, so this says nothing about whether the address had an account already.
    else if (result.status === 401) setTrouble("We couldn't send another one from here. Check your inbox and spam, or sign in and ask again.");
    else if (result.status === 429) setTrouble("That's a lot of emails. Wait a few minutes, then try again.");
    else setTrouble(result.status === 0 ? "Check your connection and try again." : (result.error ?? "Try again in a moment."));
  }

  return (
    <>
      {trouble && <AuthAlert head="That didn't send.">{trouble}</AuthAlert>}
      <div className="mt-[22px] flex items-start gap-4 border-2 border-dashed border-sb-ink bg-sb-paper-2 p-[18px]">
        <svg width="44" height="44" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true" className="flex-none text-sb-ink">
          <rect x="2.5" y="5" width="19" height="14" />
          <path d="M2.5 6l9.5 7 9.5-7" />
        </svg>
        <div className="min-w-0 text-base leading-[1.55]">
          We sent a link to <b className="wrap-anywhere">{sent?.email ?? "the address you entered"}</b>. It works for {LINK_LASTS[kind]}.
          {kind === "reset" ? " Open it on this device." : " Open it to finish setting up: uploads and the live board wait until you do."}
        </div>
      </div>
      <ul className="mt-[18px] mb-0 list-disc pl-5 text-[15px] leading-[1.7] text-sb-ink-2">
        <li>Nothing yet? Check spam or promotions.</li>
        {kind === "reset" ? (
          <li>
            Wrong address?{" "}
            <Link href={FORGOT_PATH} className={LINK}>
              Go back and fix it
            </Link>
            .
          </li>
        ) : (
          <>
            <li>If that address already has an account, the email says so instead, and you can sign in.</li>
            <li>
              Wrong address? Write to{" "}
              <a href={CONTACT_MAILTO} className={LINK}>
                {CONTACT_EMAIL}
              </a>
              .
            </li>
          </>
        )}
      </ul>
      <div className="mt-[18px] flex flex-wrap items-center gap-x-[18px] gap-y-2.5">
        {waiting > 0 ? (
          <span role="status" className="font-sb-mono text-[15px] font-semibold">
            Sent. You can resend in <span aria-hidden="true">{clock(waiting)}</span>
            <span className="sr-only">a minute</span>.
          </span>
        ) : (
          <button
            type="button"
            disabled={busy || !sent}
            onClick={() => void resend()}
            className="inline-flex min-h-[50px] cursor-pointer items-center justify-center border-0 bg-sb-stamp px-[18px] font-sb-sans text-[17px] leading-none font-semibold text-white transition-[background-color] duration-150 ease-out not-disabled:hover:bg-sb-stamp-dark disabled:cursor-not-allowed disabled:bg-sb-ink-3"
          >
            {busy ? "Sending…" : "Resend the link"}
          </button>
        )}
        {kind === "confirm" && sent && (
          <Link href={next ?? HOME_PATH} className={`inline-flex min-h-11 items-center text-[15px] font-medium ${LINK}`}>
            Continue for now
          </Link>
        )}
      </div>
    </>
  );
}
