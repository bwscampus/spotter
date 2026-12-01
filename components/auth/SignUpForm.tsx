"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { api } from "@/lib/apiClient";
import { EMAIL_NOT_RIGHT, emailProblem, NEW_PASSWORD_MIN, PASSWORD_HINT, PASSWORD_TOO_SHORT, rememberSentLink } from "@/lib/auth/checkEmail";
import { markBoothSignUp } from "@/lib/auth/next";
import { CHECK_EMAIL_PATH, withNext } from "@/lib/auth/paths";
import { signupOriginBody, type SignupOrigin } from "@/lib/auth/signupSource";
import { AuthAlert } from "./AuthCard";
import { EmailField, PasswordField, SubmitButton } from "./fields";
import { GoogleSignIn } from "./GoogleSignIn";

// =============================================================================
// Create account (design: W-SignUp).
//
// The server gives an address that already has an account exactly the same
// answer as a new one, and emails that inbox instead. So this form never says
// "you already have an account": that would tell anyone who asks which
// addresses do. Everyone goes on to "Check your email".
// =============================================================================

export function SignUpForm({ next = null, origin }: { next?: string | null; origin: SignupOrigin }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [emailError, setEmailError] = useState<string | null>(null);
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [trouble, setTrouble] = useState<string | null>(null);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const form = new FormData(event.currentTarget);
    const email = String(form.get("email") ?? "").trim();
    const password = String(form.get("password") ?? "");
    const badEmail = emailProblem(email);
    const badPassword = password.length < NEW_PASSWORD_MIN ? PASSWORD_TOO_SHORT : null;
    setEmailError(badEmail);
    setPasswordError(badPassword);
    setTrouble(null);
    if (badEmail || badPassword) return;

    setBusy(true);
    const result = await api<{ ok: true }>("POST", "/api/auth/signup", { email, password, ...signupOriginBody(origin) });
    setBusy(false);
    if (!result.ok) {
      // The server's own reasons: a common password, or an address it won't take.
      if (result.code === "weak_password") setPasswordError(result.error ?? PASSWORD_TOO_SHORT);
      else if (result.code === "bad_email") setEmailError(EMAIL_NOT_RIGHT);
      else setTrouble(result.status === 0 ? "Check your connection and try again." : (result.error ?? "Try again in a moment."));
      return;
    }
    // An account made on the way to a booth: the join says so, once.
    if (next) markBoothSignUp();
    rememberSentLink({ email, kind: "confirm" });
    router.push(withNext(CHECK_EMAIL_PATH, next));
    router.refresh();
  }

  return (
    <>
      {trouble && <AuthAlert head="That didn't go through.">{trouble}</AuthAlert>}
      <GoogleSignIn next={next} words="signup_with" origin={origin} onError={setTrouble} />
      <form onSubmit={submit} noValidate className="mt-4 flex flex-col gap-4">
        <EmailField error={emailError} />
        <PasswordField name="password" autoComplete="new-password" hint={PASSWORD_HINT} error={passwordError} />
        <SubmitButton busy={busy}>Create account</SubmitButton>
      </form>
    </>
  );
}
