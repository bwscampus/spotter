"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";
import { api } from "@/lib/apiClient";
import { NEW_PASSWORD_MIN, PASSWORD_HINT, PASSWORD_TOO_SHORT } from "@/lib/auth/checkEmail";
import { EXPIRED_LINK_PATH } from "@/lib/auth/paths";
import { HOME_PATH } from "@/lib/ui/nav";
import { AuthAlert } from "./AuthCard";
import { PasswordField, SubmitButton } from "./fields";

/**
 * Pick a new password (design: W-Reset). `token` is the emailed link's token.
 * Saving spends the link, signs the account out everywhere, and signs this
 * browser in. A link that has run out goes to Forgot password, which says so.
 */
export function ResetForm({ token }: { token: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [againError, setAgainError] = useState<string | null>(null);
  const [trouble, setTrouble] = useState<string | null>(null);

  // Take the token out of the address bar, so it is not left in the history or
  // shown on a shared screen. This form already holds it.
  useEffect(() => {
    window.history.replaceState(null, "", window.location.pathname);
  }, []);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const form = new FormData(event.currentTarget);
    const password = String(form.get("password") ?? "");
    const short = password.length < NEW_PASSWORD_MIN ? PASSWORD_TOO_SHORT : null;
    const different = !short && password !== String(form.get("again") ?? "") ? "Those two don't match. Type it again." : null;
    setPasswordError(short);
    setAgainError(different);
    setTrouble(null);
    if (short || different) return;

    setBusy(true);
    const result = await api<{ ok: true }>("POST", "/api/auth/reset-password", { token, password });
    if (result.ok) {
      // refresh() too, so Home is drawn with the session this just started.
      router.push(HOME_PATH);
      router.refresh();
      return;
    }
    setBusy(false);
    if (result.code === "invalid_token") router.replace(EXPIRED_LINK_PATH);
    else if (result.code === "weak_password") setPasswordError(result.error ?? PASSWORD_TOO_SHORT);
    else setTrouble(result.status === 0 ? "Check your connection and try again." : (result.error ?? "Try again in a moment."));
  }

  return (
    <>
      {trouble && <AuthAlert head="That didn't go through.">{trouble}</AuthAlert>}
      <form onSubmit={submit} noValidate className="mt-4 flex flex-col gap-4">
        <PasswordField name="password" label="New password" autoComplete="new-password" hint={PASSWORD_HINT} error={passwordError} />
        <PasswordField id="auth-password-again" name="again" label="Type it again" autoComplete="new-password" error={againError} />
        <SubmitButton busy={busy}>Save and sign in</SubmitButton>
      </form>
    </>
  );
}
