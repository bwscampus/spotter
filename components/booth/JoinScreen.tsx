"use client";

import { SignIn } from "@/components/auth/SignIn";
import type { SignInVariant } from "@/components/auth/SignInForm";
import { authClient } from "@/lib/auth/client";
import { JoinPanel, joinIntro, type JoinClosed, type JoinInvite } from "./JoinPanel";

/**
 * The Join page wired up (SPEC, Booth Partner Invite): the real sign-in,
 * coming back to this link; Join, which opens the partner's board; and
 * "Not you?", which signs out and stays here.
 */
export function JoinScreen({
  invite,
  closed,
  next,
  variant,
  home,
  signedInAs,
  join,
}: {
  invite: JoinInvite | null;
  closed: JoinClosed | null;
  /** This link's own address, to come back to after signing in. */
  next: string;
  variant: SignInVariant;
  home: string;
  /** The signed-in account's name, or null when signed out. */
  signedInAs: string | null;
  join: () => Promise<{ ok: true; goTo: string } | { ok: false }>;
}) {
  return (
    <JoinPanel
      invite={invite}
      closed={closed}
      home={home}
      as={
        signedInAs !== null
          ? {
              signedIn: true,
              name: signedInAs,
              phone: variant === "phone",
              join: async () => {
                const result = await join();
                if (result.ok) window.location.assign(result.goTo);
                return { ok: result.ok };
              },
              signOut: () => {
                void authClient.signOut().finally(() => window.location.reload());
              },
            }
          : { signedIn: false, form: <SignIn next={next} variant={variant} intro={joinIntro} /> }
      }
    />
  );
}
