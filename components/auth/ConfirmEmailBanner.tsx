"use client";

import { usePathname, useRouter } from "next/navigation";
import { useState } from "react";
import { api } from "@/lib/apiClient";
import { CHECK_EMAIL_PATH } from "@/lib/auth/paths";
import { CONTACT_EMAIL, CONTACT_MAILTO } from "@/lib/ui/site";
import { APP_NAME } from "@/lib/brand";

/**
 * Across the top of every page while an email/password account has not
 * confirmed its address. Until it does, nothing that spends money works (the
 * paid routes run requireVerifiedUser, AUTH-2); everything else does. Google
 * accounts never see this: Google has verified the address already.
 *
 * It names the address on file, so a typo can be spotted, and how to reach a
 * person, and it says when the email could not be sent (Nov 1).
 *
 * Drawn in the new look (build phase 4) on every page, old or new. It stays
 * off the two pages that are about this very thing: "Check your email" and
 * the page a confirmation link opens.
 */
export function ConfirmEmailBanner({ email }: { email: string | null }) {
  const router = useRouter();
  const [state, setState] = useState<"idle" | "sending" | "sent" | "failed">("idle");
  const [error, setError] = useState<string | null>(null);
  const pathname = usePathname();
  if (pathname === CHECK_EMAIL_PATH || pathname === "/auth/verify") return null;

  const resend = async () => {
    setState("sending");
    setError(null);
    const result = await api<{ ok: true; alreadyConfirmed?: boolean }>("POST", "/api/auth/resend-verification");
    if (result.ok && result.data.alreadyConfirmed) {
      // Confirmed in another tab or browser: the layout draws this banner, so read it again.
      router.refresh();
      return;
    }
    setState(result.ok ? "sent" : "failed");
    if (!result.ok) setError(result.error ?? null);
  };

  return (
    <div role="status" className="sb flex flex-wrap items-center gap-x-4 gap-y-1 border-b-2 border-sb-ink bg-sb-highlighter px-[clamp(16px,4vw,48px)] py-2 text-base text-sb-ink">
      <p className="m-0">
        <span className="font-semibold">Confirm your email</span> to import rosters and call games. Open the link {APP_NAME}
        sent to {email ? <span className="font-semibold">{email}</span> : "your address"} (check spam too).
      </p>
      {state === "sent" ? (
        <span className="font-semibold">Sent. Check your inbox.</span>
      ) : state === "failed" && error ? (
        <span className="font-semibold text-sb-stamp-dark">{error}</span>
      ) : (
        <button
          type="button"
          onClick={() => void resend()}
          disabled={state === "sending"}
          className="inline-flex min-h-11 cursor-pointer items-center border-0 bg-transparent p-0 font-sb-sans text-base font-semibold text-sb-ink underline disabled:cursor-not-allowed disabled:text-sb-ink-2"
        >
          {state === "sending" ? "Sending..." : state === "failed" ? "Could not send. Try again" : "Send it again"}
        </button>
      )}
      <span>
        Stuck?{" "}
        <a href={CONTACT_MAILTO} className="text-sb-ink underline">
          {CONTACT_EMAIL}
        </a>
      </span>
    </div>
  );
}
