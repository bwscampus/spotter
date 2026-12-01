import type { Metadata } from "next";
import { AuthCard, AuthScreen } from "@/components/auth/AuthCard";
import type { AuthPageProps } from "@/components/auth/authPage";
import { CheckEmail } from "@/components/auth/CheckEmail";
import { safeNext } from "@/lib/auth/next";
import { SIGN_IN_PATH } from "@/lib/auth/paths";

export const metadata: Metadata = { title: "Check your email" };

/** /check-email (design: W-Check), after Create account or Forgot password. */
export default async function CheckYourEmail({ searchParams }: AuthPageProps) {
  const next = safeNext((await searchParams).next);
  return (
    <AuthScreen>
      <AuthCard band="CHECK YOUR EMAIL" title="Check your email." sub="One more step." foot={{ text: "Used Google instead?", href: SIGN_IN_PATH, label: "Back to sign in" }}>
        <CheckEmail next={next} />
      </AuthCard>
    </AuthScreen>
  );
}
