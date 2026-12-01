"use client";

import { usePathname } from "next/navigation";
import { Suspense } from "react";
import { ButtonLink } from "@/components/ds/Button";
import { TopBar } from "@/components/ds/Chrome";
import { ProfileButton } from "@/components/ds/ProfileButton";
import { NavTabs } from "@/components/ds/Tabs";
import { APP_TABS, CREATE_GAME_PATH, currentTab } from "@/lib/nav";

// Shown until sign-in exists; then it's the signed-in person's initials.
const PLACEHOLDER_INITIALS = "JS";

function CurrentTabs() {
  return <NavTabs items={[...APP_TABS]} current={currentTab(usePathname())?.label ?? ""} label="Main" />;
}

/** The header of every signed-in page (SPEC, Home Screen): name, tabs, Create game, profile. */
export function AppHeader() {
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
          <ButtonLink href={CREATE_GAME_PATH}>Create game</ButtonLink>
          <ProfileButton initials={PLACEHOLDER_INITIALS} />
        </>
      }
    />
  );
}
