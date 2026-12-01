import type { Metadata } from "next";
import { LegalPage } from "@/components/site/legal/LegalPage";
import { PRIVACY_SECTIONS, PRIVACY_SHORT } from "@/components/site/legal/privacyText";
import { getViewerId } from "@/lib/auth/viewer";
import { APP_NAME } from "@/lib/brand";

export const metadata: Metadata = {
  title: "Privacy",
  description: `What ${APP_NAME} stores, where it is kept, who processes it, and how to delete it.`,
};

/** /privacy (design: W-Privacy). The words are in components/site/legal/privacyText.tsx. */
export default async function Privacy() {
  return (
    <LegalPage
      signedIn={(await getViewerId()) !== null}
      kicker="PRIVACY POLICY"
      title="Privacy policy"
      lede="What we collect, what we never keep, and what you can do about it."
      short={PRIVACY_SHORT}
      sections={PRIVACY_SECTIONS}
      other={{ href: "/terms", label: "Terms of service" }}
    />
  );
}
