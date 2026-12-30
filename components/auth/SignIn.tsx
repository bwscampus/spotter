"use client";

import { useSyncExternalStore } from "react";
import { SignInForm, type SignInIntro, type SignInVariant } from "@/components/auth/SignInForm";
import { isTouchMac } from "@/components/shell/TouchHint";
import { authClient } from "@/lib/auth/client";
import { CONTINUE_ON_LAPTOP_PATH, SIGN_IN_PATH } from "@/lib/nav";

const noSubscribe = () => () => {};

/**
 * The Sign-In screen, wired to Better Auth. `next` has already been made safe
 * (safeNext). `variant` comes from the server's read of the browser; an iPad
 * reads as a Mac there, so the browser corrects it (lib/device.ts).
 */
export function SignIn({
  next,
  notice,
  variant: fromServer,
  intro,
}: {
  next: string;
  notice?: string;
  variant: SignInVariant;
  /** Another page's heading (the Join page), by the variant the browser turned out to be. */
  intro?: (variant: SignInVariant) => SignInIntro;
}) {
  const touchMac = useSyncExternalStore(noSubscribe, isTouchMac, () => false);
  const variant: SignInVariant = touchMac ? "phone" : fromServer;
  // A phone signs in, then lands on its continue page, which emails the laptop link (Jed, Dec 2).
  const after = variant === "phone" ? `${CONTINUE_ON_LAPTOP_PATH}?next=${encodeURIComponent(next)}` : next;
  const errorUrl = (failed: "link" | "google") => `${SIGN_IN_PATH}?failed=${failed}&next=${encodeURIComponent(next)}`;
  return (
    <SignInForm
      notice={notice}
      variant={variant}
      intro={intro?.(variant)}
      actions={{
        google: async () => {
          // Offline it throws instead of answering.
          const answer = await authClient.signIn.social({ provider: "google", callbackURL: after, errorCallbackURL: errorUrl("google") }).catch(() => null);
          return { ok: answer !== null && !answer.error };
        },
        sendLink: async (email) => {
          const answer = await authClient.signIn.magicLink({ email, callbackURL: after, errorCallbackURL: errorUrl("link") }).catch(() => null);
          return { ok: answer !== null && !answer.error, tooMany: answer?.error?.status === 429 };
        },
      }}
    />
  );
}
