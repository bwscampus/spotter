"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { authClient } from "@/lib/auth/client";
import { applyMode, rememberedMode, type DisplayMode } from "@/lib/displayMode";
import { SIGN_IN_PATH } from "@/lib/nav";
import { OFFLINE } from "@/lib/uploadWhy";
import { ProfileWindow, type AboutYouPatch, type ProfileActions, type ProfileData } from "./ProfileWindow";

/** Every key StatCast keeps in this browser (game logs, counts, mic choice, display mode). */
function forgetThisBrowser() {
  for (const store of [window.localStorage, window.sessionStorage]) {
    try {
      for (const key of Object.keys(store)) if (/^(spotter|statcast)\b/i.test(key)) store.removeItem(key);
    } catch {
      // Storage blocked: nothing was kept there either.
    }
  }
}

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
  const [signOutFailed, setSignOutFailed] = useState<string>();
  // The whole of Profile as it should be, so a change to one part sends the rest as it is.
  const about = useRef<Required<AboutYouPatch> | null>(null);
  // Saves go out one after another, so a later one never carries older values, and a page refresh after a
  // name change comes after any mode the person just picked is stored.
  const queue = useRef<Promise<unknown>>(Promise.resolve());
  const saving = useRef(0);
  const save = (body: object): Promise<boolean> => {
    saving.current += 1;
    const run = queue.current.then(() => patchAccount(body)).finally(() => (saving.current -= 1));
    queue.current = run.catch(() => undefined);
    return run;
  };

  useEffect(() => {
    // Not while a save is on its way: the account's mode may be about to change.
    if (saving.current === 0 && rememberedMode() !== mode) applyMode(mode);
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
      const before = about.current;
      const next = { ...before, ...patch };
      about.current = next;
      const ok = await save({
        aboutYou: { name: next.name, sports: next.sports, otherSports: next.otherSports.join(", "), roles: next.roles },
      });
      if (!ok) {
        // Put back only what this save changed, keeping anything changed since.
        about.current = { ...about.current, ...Object.fromEntries(Object.keys(patch).map((key) => [key, before[key as keyof typeof before]])) };
      } else if (patch.name !== undefined) {
        // A new name changes the initials on the profile button.
        router.refresh();
      }
      return ok;
    },
    setMode: async (next) => {
      applyMode(next);
      const ok = await save({ mode: next });
      // The header's copy of the account's mode is then the new one.
      if (ok) router.refresh();
      return ok;
    },
    setEmails: async (patch) => {
      const ok = await save(patch);
      // Games greys its switches from the account's reminder setting.
      if (ok && patch.reminderEmails !== undefined) router.refresh();
      return ok;
    },
    deleteAccount: async () => {
      try {
        const response = await fetch("/api/account", {
          method: "DELETE",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ confirm: "DELETE" }),
        });
        if (!response.ok) return false;
      } catch {
        return false;
      }
      // The account is gone: clear the sign-in cookie and everything StatCast kept in this browser, then the landing page says so.
      await authClient.signOut().catch(() => undefined);
      forgetThisBrowser();
      // A full load on purpose: nothing of the deleted account's pages may stay in memory.
      // eslint-disable-next-line @next/next/no-location-assign-relative-destination
      window.location.assign("/?deleted=1");
      return true;
    },
    signOut: async () => {
      setSigningOut(true);
      setSignOutFailed(undefined);
      // Offline it throws instead of answering.
      const answer = await authClient.signOut().catch(() => null);
      if (!answer || answer.error) {
        // Still signed in: say so instead of bouncing off the Sign-In screen.
        setSigningOut(false);
        setSignOutFailed(navigator.onLine ? "Sign out didn't go through. Try again." : OFFLINE);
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
      signOutProblem={signOutFailed}
      onOpenChange={(open) => {
        if (open) {
          setData(null);
          void load();
        }
      }}
    />
  );
}
