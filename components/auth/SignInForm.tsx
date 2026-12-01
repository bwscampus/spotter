"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { api } from "@/lib/apiClient";
import { emailProblem } from "@/lib/auth/checkEmail";
import { FORGOT_PATH } from "@/lib/auth/paths";
import { HOME_PATH } from "@/lib/ui/nav";
import { AuthAlert } from "./AuthCard";
import { EmailField, isOver, PasswordField, PausedButton, SubmitButton, useCountdown } from "./fields";
import { GoogleSignIn } from "./GoogleSignIn";

// =============================================================================
// Sign in (design: W-Auth, W-Auth-Wrong, W-Auth-TooMany).
//
// The server answers a wrong password, an unknown address and a Google-only
// account in exactly the same way, and counts wrong tries by address whether
// or not it has an account. So nothing this form says, "2 tries left" and the
// pause included, tells anyone which addresses have accounts.
// =============================================================================

const RESET = { href: FORGOT_PATH, label: "Reset password" };

type Trouble = { kind: "wrong"; triesLeft: number | null } | { kind: "other"; message: string } | null;

/** "2 tries left", "1 try left". */
const tries = (left: number) => `${left} ${left === 1 ? "try" : "tries"} left before a short lockout.`;

export function SignInForm({ next = null }: { /** A booth invite to go back to instead of Home. */ next?: string | null }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [emailError, setEmailError] = useState<string | null>(null);
  const [trouble, setTrouble] = useState<Trouble>(null);
  // When the pause ends, as a clock time. Null when sign-in is not paused.
  const [pausedUntil, setPausedUntil] = useState<number | null>(null);
  const secondsLeft = useCountdown(pausedUntil);
  const paused = pausedUntil !== null && secondsLeft > 0;
  // The pause is over: forget its end time, so the countdown's timer stops too.
  if (pausedUntil !== null && secondsLeft === 0 && isOver(pausedUntil)) setPausedUntil(null);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || paused) return;
    const form = new FormData(event.currentTarget);
    const email = String(form.get("email") ?? "").trim();
    const problem = emailProblem(email);
    setEmailError(problem);
    setTrouble(null);
    if (problem) return;

    setBusy(true);
    const result = await api<{ ok: true }>("POST", "/api/auth/signin", { email, password: String(form.get("password") ?? "") });
    setBusy(false);
    if (result.ok) {
      // refresh() too, so the next page is drawn with the new session and not from the signed-out cache.
      router.push(next ?? HOME_PATH);
      router.refresh();
      return;
    }
    if (result.code === "locked") {
      const seconds = Number(result.fields?.retryAfterSeconds);
      setPausedUntil(Date.now() + (Number.isFinite(seconds) && seconds > 0 ? seconds : 15 * 60) * 1000);
    } else if (result.code === "invalid_credentials") {
      const left = Number(result.fields?.triesLeft);
      setTrouble({ kind: "wrong", triesLeft: Number.isFinite(left) ? left : null });
    } else {
      setTrouble({
        kind: "other",
        message: result.status === 0 ? "Check your connection and try again." : (result.error ?? "Try again in a moment."),
      });
    }
  }

  return (
    <>
      {paused && (
        <AuthAlert head="Too many tries." link={RESET}>
          For your security, sign-in is paused for 15 minutes. You can still reset your password now.
        </AuthAlert>
      )}
      {!paused && trouble?.kind === "wrong" && (
        <AuthAlert head="That password doesn't match." link={RESET}>
          Try again, or reset it.{trouble.triesLeft !== null ? ` ${tries(trouble.triesLeft)}` : ""}
        </AuthAlert>
      )}
      {!paused && trouble?.kind === "other" && <AuthAlert head="That didn't go through.">{trouble.message}</AuthAlert>}

      <GoogleSignIn next={next} onError={(message) => setTrouble(message ? { kind: "other", message } : null)} />

      <form onSubmit={submit} noValidate className="mt-4 flex flex-col gap-4">
        <EmailField error={emailError} />
        <PasswordField name="password" autoComplete="current-password" forgot invalid={!paused && trouble?.kind === "wrong"} />
        {paused ? <PausedButton seconds={secondsLeft} /> : <SubmitButton busy={busy}>Sign in</SubmitButton>}
      </form>
    </>
  );
}
