import type { Metadata } from "next";
import { AuthCard, AuthScreen } from "@/components/auth/AuthCard";
import { VerifyEmail } from "@/components/auth/VerifyEmail";
import { SIGN_IN_PATH } from "@/lib/auth/paths";

// No referrer: the address holds the link's token until the page takes it out.
export const metadata: Metadata = { title: "Confirm your email", referrer: "no-referrer" };

/** Where a confirmation link lands (`/auth/verify?token=...`). The address never changes: it is in emails already sent. */
export default function VerifyEmailPage() {
  return (
    <AuthScreen>
      <AuthCard band="CONFIRM YOUR EMAIL" title="Confirming your email." sub="This takes a moment." foot={{ text: "Not signed in?", href: SIGN_IN_PATH, label: "Sign in" }}>
        <VerifyEmail />
      </AuthCard>
    </AuthScreen>
  );
}
