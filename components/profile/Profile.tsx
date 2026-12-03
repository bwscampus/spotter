"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { authClient } from "@/lib/auth/client";
import { applyMode, rememberedMode, type DisplayMode } from "@/lib/displayMode";
import { SIGN_IN_PATH } from "@/lib/nav";
import { ProfileWindow, type AboutYouPatch, type ProfileActions, type ProfileData } from "./ProfileWindow";

async function patchAccount(body: object): Promise<boolean> {
  try {
    const response = await fetch("/api/account", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    return response.ok;
  } catch {
    return false;
  }
}

/**
 * The profile button and window wired to /api/account (Jed, Dec 2). It reads
 * the account each time it opens. `mode` is the account's saved display mode:
 * this browser takes it on, so a laptop signed in for the first time opens in
 * Night booth from its first page.
 */
export function Profile({ initials, mode }: { initials: string; mode: DisplayMode }) {
  const router = useRouter();
  const [data, setData] = useState<ProfileData | null>(null);
  const [failed, setFailed] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const [signOutFailed, setSignOutFailed] = useState(false);
  // The whole of Profile as last saved, so a change to one part sends the rest as it is.
  const about = useRef<Required<AboutYouPatch> | null>(null);

  useEffect(() => {
    if (rememberedMode() !== mode) applyMode(mode);
  }, [mode]);

  const load = async () => {
    setFailed(false);
    try {
      const response = await fetch("/api/account");
      const body = (await response.json().catch(() => null)) as { account?: ProfileData } | null;
      if (!response.ok || !body?.account) throw new Error("not loaded");
      const account = body.account;
      about.current = { name: account.name, sports: account.sports, otherSports: account.otherSports, roles: account.roles };
      setData(account);
    } catch {
      setFailed(true);
    }
  };

  const actions: ProfileActions = {
    saveAboutYou: async (patch) => {
      if (!about.current) return false;
      const next = { ...about.current, ...patch };
      const ok = await patchAccount({
        aboutYou: { name: next.name, sports: next.sports, otherSports: next.otherSports.join(", "), roles: next.roles },
      });
      if (ok) {
        about.current = next;
        // A new name changes the initials on the profile button.
        if (patch.name !== undefined) router.refresh();
      }
      return ok;
    },
    setMode: async (next) => {
      applyMode(next);
      return patchAccount({ mode: next });
    },
    setEmails: (patch) => patchAccount(patch),
    signOut: async () => {
      setSigningOut(true);
      setSignOutFailed(false);
      const { error } = await authClient.signOut();
      if (error) {
        // Still signed in: say so instead of bouncing off the Sign-In screen.
        setSigningOut(false);
        setSignOutFailed(true);
        return;
      }
      router.replace(SIGN_IN_PATH);
      router.refresh();
    },
  };

  return (
    <ProfileWindow
      initials={initials}
      data={data}
      failed={failed}
      actions={actions}
      signingOut={signingOut}
      signOutProblem={signOutFailed ? "Sign out didn't go through. Try again." : undefined}
      onOpenChange={(open) => {
        if (open) {
          setData(null);
          void load();
        }
      }}
    />
  );
}
