import type { Metadata } from "next";
import { AuthCard, AuthScreen } from "@/components/auth/AuthCard";
import { signedOutOnly, type AuthPageProps } from "@/components/auth/authPage";
import { BoothNote } from "@/components/auth/BoothNote";
import { SignUpForm } from "@/components/auth/SignUpForm";
import { SIGN_IN_PATH, withNext } from "@/lib/auth/paths";
import { readSignupOrigin } from "@/lib/auth/signupSource";

export const metadata: Metadata = { title: "Create account" };

/** /sign-up (design: W-SignUp). The address may say which page the visitor came from (?from=demo). */
export default async function SignUp({ searchParams }: AuthPageProps) {
  const { query, next } = await signedOutOnly(searchParams);
  // Someone invited to a booth came for that, whatever page they passed through.
  const origin = readSignupOrigin(next ? { ...query, from: "booth" } : query);
  return (
    <AuthScreen aside="get" note={<BoothNote next={next} />}>
      <AuthCard
        band="CREATE ACCOUNT"
        title="Set up your first game."
        sub="Free while we launch."
        foot={{ text: "Already have an account?", href: withNext(SIGN_IN_PATH, next), label: "Sign in" }}
        legal
      >
        <SignUpForm next={next} origin={origin} />
      </AuthCard>
    </AuthScreen>
  );
}
