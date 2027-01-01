"use client";

import { usePathname } from "next/navigation";
import { Suspense } from "react";
import { ButtonLink } from "@/components/ds/Button";
import { TopBar } from "@/components/ds/Chrome";
import { NavTabs } from "@/components/ds/Tabs";
import { Profile } from "@/components/profile/Profile";
import type { DisplayMode } from "@/lib/displayMode";
import { APP_TABS, CREATE_GAME_PATH, currentTab } from "@/lib/nav";

/** `mode`: the account's saved Light or Night booth, which this browser takes on (Jed, Dec 2). */
export type HeaderAccount = { initials: string; email: string; mode: DisplayMode };

function CurrentTabs() {
  return <NavTabs items={[...APP_TABS]} current={currentTab(usePathname())?.label ?? ""} label="Main" />;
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
          {/* Nor beside a page's own large one (SPEC: only one of the two shows): Games with no games yet.
              Asks for the tab too, because Next keeps a page you left in the document, hidden. */}
          <ButtonLink
            href={CREATE_GAME_PATH}
            className="shrink-0 phone:hidden [body:has([data-own-create]):has(header_a[href='/games'][aria-current])_&]:hidden"
          >
            Create game
          </ButtonLink>
          {account ? <Profile initials={account.initials} mode={account.mode} /> : <span className="size-12" aria-hidden="true" />}
        </>
      }
    />
  );
}
