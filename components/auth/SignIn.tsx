"use client";

import { SignInForm } from "@/components/auth/SignInForm";
import { authClient } from "@/lib/auth/client";
import { SIGN_IN_PATH } from "@/lib/nav";

/** The Sign-In screen, wired to Better Auth. `next` has already been made safe (safeNext). */
export function SignIn({ next, notice }: { next: string; notice?: string }) {
  const errorUrl = (failed: "link" | "google") => `${SIGN_IN_PATH}?failed=${failed}&next=${encodeURIComponent(next)}`;
  return (
    <SignInForm
      notice={notice}
      actions={{
        google: async () => {
          const { error } = await authClient.signIn.social({ provider: "google", callbackURL: next, errorCallbackURL: errorUrl("google") });
          return { ok: !error };
        },
        sendLink: async (email) => {
          const { error } = await authClient.signIn.magicLink({ email, callbackURL: next, errorCallbackURL: errorUrl("link") });
          return { ok: !error, tooMany: error?.status === 429 };
        },
      }}
    />
  );
}
