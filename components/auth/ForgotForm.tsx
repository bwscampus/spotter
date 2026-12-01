"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { api } from "@/lib/apiClient";
import { EMAIL_NOT_RIGHT, emailProblem, rememberSentLink } from "@/lib/auth/checkEmail";
import { CHECK_EMAIL_PATH } from "@/lib/auth/paths";
import { AuthAlert } from "./AuthCard";
import { EmailField, SubmitButton } from "./fields";

/**
 * Forgot password (design: W-Forgot, W-Reset-Expired). The server answers the
 * same whether or not the address has an account, so this always goes on to
 * "Check your email". `expired`: a reset link that had run out sent you here.
 */
export function ForgotForm({ expired = false }: { expired?: boolean }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [emailError, setEmailError] = useState<string | null>(null);
  const [trouble, setTrouble] = useState<string | null>(null);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const email = String(new FormData(event.currentTarget).get("email") ?? "").trim();
    const problem = emailProblem(email);
    setEmailError(problem);
    setTrouble(null);
    if (problem) return;

    setBusy(true);
    const result = await api<{ ok: true }>("POST", "/api/auth/forgot-password", { email });
    setBusy(false);
    if (!result.ok) {
      if (result.code === "bad_email") setEmailError(EMAIL_NOT_RIGHT);
      else setTrouble(result.status === 0 ? "Check your connection and try again." : (result.error ?? "Try again in a moment."));
      return;
    }
    rememberSentLink({ email, kind: "reset" });
    router.push(CHECK_EMAIL_PATH);
  }

  return (
    <>
      {expired && !trouble && <AuthAlert head="That link expired.">Reset links work for 30 minutes. Send a new one below.</AuthAlert>}
      {trouble && <AuthAlert head="That didn't go through.">{trouble}</AuthAlert>}
      <form onSubmit={submit} noValidate className="mt-4 flex flex-col gap-4">
        <EmailField error={emailError} />
        <SubmitButton busy={busy}>Send reset link</SubmitButton>
      </form>
    </>
  );
}
