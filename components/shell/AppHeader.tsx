"use client";

import { usePathname, useRouter } from "next/navigation";
import { Suspense, useState } from "react";
import { AccountWindow } from "@/components/ds/AccountWindow";
import { ButtonLink } from "@/components/ds/Button";
import { TopBar } from "@/components/ds/Chrome";
import { NavTabs } from "@/components/ds/Tabs";
import { authClient } from "@/lib/auth/client";
import { APP_TABS, CREATE_GAME_PATH, SIGN_IN_PATH, currentTab } from "@/lib/nav";

export type HeaderAccount = { initials: string; email: string };

function CurrentTabs() {
  return <NavTabs items={[...APP_TABS]} current={currentTab(usePathname())?.label ?? ""} label="Main" />;
}

function Account({ account }: { account: HeaderAccount }) {
  const router = useRouter();
  const [signingOut, setSigningOut] = useState(false);
  const [failed, setFailed] = useState(false);
  return (
    <AccountWindow
      initials={account.initials}
      email={account.email}
      signingOut={signingOut}
      problem={failed ? "Sign out didn't go through. Try again." : undefined}
      onSignOut={async () => {
        setSigningOut(true);
        setFailed(false);
        const { error } = await authClient.signOut();
        if (error) {
          // Still signed in: say so instead of bouncing off the Sign-In screen.
          setSigningOut(false);
          setFailed(true);
          return;
        }
        router.replace(SIGN_IN_PATH);
        router.refresh();
      }}
    />
  );
}

/**
 * The header of every signed-in page (SPEC, Home Screen): name, tabs, Create
 * game, and the profile button. Without an account (while the session is
 * still being read) the profile button's place stays empty.
 */
export function AppHeader({ account }: { account: HeaderAccount | null }) {
  return (
    <TopBar
      tabs={
        // Under Cache Components, usePathname suspends on a page with an unknown
        // dynamic param (a team's page, later): draw the tabs unmarked meanwhile.
        <Suspense fallback={<NavTabs items={[...APP_TABS]} current="" label="Main" />}>
          <CurrentTabs />
        </Suspense>
      }
      actions={
        <>
          {/* Phones are view only (Jed): no Create game there. */}
          <ButtonLink href={CREATE_GAME_PATH} className="max-md:hidden">
            Create game
          </ButtonLink>
          {account ? <Account account={account} /> : <span className="size-12" aria-hidden="true" />}
        </>
      }
    />
  );
}
