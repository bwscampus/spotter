"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { api } from "@/lib/apiClient";
import { HOME_PATH } from "@/lib/ui/nav";
import { AuthAlert } from "./AuthCard";

type State = { step: "checking" } | { step: "done" } | { step: "failed"; error: string } | { step: "resent" };

const BIG =
  "mt-[22px] flex min-h-[50px] w-full cursor-pointer items-center justify-center border-0 px-[18px] font-sb-sans text-[17px] leading-none font-semibold text-white no-underline " +
  "transition-[background-color] duration-150 ease-out disabled:cursor-not-allowed disabled:bg-sb-ink-3";

/**
 * What a confirmation link does when it is opened (`/auth/verify?token=...`).
 * It posts the token once and says how it went. Opening the link is the proof,
 * so it works signed in or not, in any browser. The token is taken out of the
 * address bar as soon as it is read.
 */
export function VerifyEmail() {
  const router = useRouter();
  const [state, setState] = useState<State>({ step: "checking" });
  const [resending, setResending] = useState(false);
  // React runs effects twice in development; a link works once, so post it once.
  const posted = useRef(false);

  useEffect(() => {
    if (posted.current) return;
    posted.current = true;
    const token = new URLSearchParams(window.location.search).get("token") ?? "";
    // Through the router, not history alone: the refresh below would put the old address, token and all, back.
    router.replace(window.location.pathname);
    void (async () => {
      if (!token) {
        setState({ step: "failed", error: "This page needs the link from a confirmation email." });
        return;
      }
      const result = await api<{ ok: true }>("POST", "/api/auth/verify-email", { token });
      if (result.ok) {
        setState({ step: "done" });
        // The layout drew the "Confirm your email" banner; read it again so it goes.
        router.refresh();
        return;
      }
      console.warn(`[Spotter] Email confirmation was refused (${result.code ?? result.status}).`);
      setState({ step: "failed", error: result.error ?? "Could not confirm the address. Try the link again." });
    })();
  }, [router]);

  async function resend() {
    setResending(true);
    const result = await api<{ ok: true; alreadyConfirmed?: boolean }>("POST", "/api/auth/resend-verification");
    setResending(false);
    if (result.ok && result.data.alreadyConfirmed) {
      setState({ step: "done" });
      router.refresh();
    } else if (result.ok) setState({ step: "resent" });
    else {
      setState({
        step: "failed",
        error: result.status === 401 ? "Sign in first, then ask for a new link here." : (result.error ?? "Could not send a new link. Try again."),
      });
    }
  }

  if (state.step === "checking") {
    return (
      <p role="status" className="mt-[22px] mb-0 text-base">
        Confirming your email…
      </p>
    );
  }
  if (state.step === "done") {
    return (
      <>
        <p role="status" className="mt-[22px] mb-0 border-2 border-sb-ink bg-sb-paper-2 px-3.5 py-3 text-base">
          <b>Email confirmed.</b> Uploads and the live board are open to this account now.
        </p>
        <Link href={HOME_PATH} className={`${BIG} bg-sb-stamp hover:bg-sb-stamp-dark`}>
          Go to your home
        </Link>
      </>
    );
  }
  if (state.step === "resent") {
    return (
      <p role="status" className="mt-[22px] mb-0 border-2 border-dashed border-sb-ink bg-sb-paper-2 px-3.5 py-3 text-base">
        A new link is on its way. It works for 24 hours, once.
      </p>
    );
  }
  return (
    <>
      <AuthAlert head="That link didn't work.">{state.error}</AuthAlert>
      <p className="mt-3.5 mb-0 text-[15px] text-sb-ink-2">Confirmation links work for 24 hours, once. Signed in, you can ask for a new one.</p>
      <button type="button" disabled={resending} onClick={() => void resend()} className={`${BIG} bg-sb-ink not-disabled:hover:bg-sb-ink-2`}>
        {resending ? "Sending…" : "Send a new link"}
      </button>
    </>
  );
}
