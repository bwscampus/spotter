import type { Metadata } from "next";
import { AboutStep } from "@/components/setup/AboutStep";
import { SetupFrame } from "@/components/setup/SetupFrame";
import { pageUser } from "@/lib/server/pageUser";
import { getAbout, getBoardChoices } from "@/lib/server/repo/account";
import { nameToUse } from "@/lib/setup/choices";

export const metadata: Metadata = { title: "About you" };

/** Setup step 1 (design: O-About). Everything shown is this account's own, read by its session. */
export default async function SetupAbout() {
  // Not sent to setup from setup: these pages are where that redirect lands.
  const user = await pageUser({ onboarding: "skip" });
  const [about, choices] = await Promise.all([getAbout(user.id), getBoardChoices(user.id)]);
  return (
    <SetupFrame step="about">
      <AboutStep
        initial={{
          name: nameToUse(choices.displayName, choices.accountName) ?? "",
          nameFromAccount: choices.displayName === null && Boolean(choices.accountName),
          sports: about.sports,
          otherSports: about.otherSports,
          roles: about.roles,
        }}
      />
    </SetupFrame>
  );
}
