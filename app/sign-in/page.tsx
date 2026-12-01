import type { Metadata } from "next";
import { AuthCard, AuthScreen } from "@/components/auth/AuthCard";
import { signedOutOnly, type AuthPageProps } from "@/components/auth/authPage";
import { BoothNote } from "@/components/auth/BoothNote";
import { SignInForm } from "@/components/auth/SignInForm";
import { SIGN_UP_PATH, withNext } from "@/lib/auth/paths";

export const metadata: Metadata = { title: "Sign in" };

/** /sign-in (design: W-Auth). */
export default async function SignIn({ searchParams }: AuthPageProps) {
  const { next } = await signedOutOnly(searchParams);
  return (
    <AuthScreen active="signin" note={<BoothNote next={next} />}>
      <AuthCard
        band="SIGN IN"
        title="Welcome back."
        sub="Your teams, boards and pronunciations are where you left them."
        foot={{ text: "New here?", href: withNext(SIGN_UP_PATH, next), label: "Create an account" }}
        legal
      >
        <SignInForm next={next} />
      </AuthCard>
    </AuthScreen>
  );
}
