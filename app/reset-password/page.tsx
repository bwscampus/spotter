import type { Metadata } from "next";
import { AuthAlert, AuthCard, AuthScreen } from "@/components/auth/AuthCard";
import type { AuthPageProps } from "@/components/auth/authPage";
import { ResetForm } from "@/components/auth/ResetForm";
import { FORGOT_PATH, SIGN_IN_PATH } from "@/lib/auth/paths";

// No referrer: the address holds the link's token until the form takes it out.
export const metadata: Metadata = { title: "Pick a new password", referrer: "no-referrer" };

/**
 * Where a reset link lands (`/reset-password?token=...`, design: W-Reset). The
 * page does not check the token: the form posts it with the new password, and
 * the server says then whether the link still works, so it is spent only once.
 */
export default async function ResetPassword({ searchParams }: AuthPageProps) {
  const { token } = await searchParams;
  const hasToken = typeof token === "string" && token.length > 0;
  return (
    <AuthScreen>
      <AuthCard
        band="NEW PASSWORD"
        title="Pick a new password."
        sub="This signs you out everywhere else."
        foot={{ text: "Changed your mind?", href: SIGN_IN_PATH, label: "Back to sign in" }}
      >
        {hasToken ? (
          <ResetForm token={token} />
        ) : (
          <AuthAlert head="This page needs a reset link." link={{ href: FORGOT_PATH, label: "Send a reset link" }}>
            Open the link from your reset email, or ask for a new one.
          </AuthAlert>
        )}
      </AuthCard>
    </AuthScreen>
  );
}
