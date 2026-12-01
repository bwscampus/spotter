import type { Metadata } from "next";
import { AuthCard, AuthScreen } from "@/components/auth/AuthCard";
import type { AuthPageProps } from "@/components/auth/authPage";
import { ForgotForm } from "@/components/auth/ForgotForm";
import { SIGN_IN_PATH } from "@/lib/auth/paths";

export const metadata: Metadata = { title: "Reset your password" };

/** /forgot-password (design: W-Forgot). With ?expired=1 it says the reset link had run out (W-Reset-Expired). */
export default async function ForgotPassword({ searchParams }: AuthPageProps) {
  const { expired } = await searchParams;
  return (
    <AuthScreen active="signin">
      <AuthCard
        band="FORGOT PASSWORD"
        title="Reset your password."
        sub="Enter the email you signed up with. We'll send a link to set a new one."
        foot={{ text: "Remembered it?", href: SIGN_IN_PATH, label: "Back to sign in" }}
      >
        <ForgotForm expired={expired === "1"} />
      </AuthCard>
    </AuthScreen>
  );
}
