import type { Metadata } from "next";
import { LegalPage } from "@/components/site/legal/LegalPage";
import { TERMS_SECTIONS } from "@/components/site/legal/termsText";
import { getViewerId } from "@/lib/auth/viewer";
import { APP_NAME } from "@/lib/brand";

export const metadata: Metadata = {
  title: "Terms",
  description: `The rules for using ${APP_NAME}, in plain language.`,
};

/** /terms (design: W-Terms). The words are in components/site/legal/termsText.tsx. */
export default async function Terms() {
  return (
    <LegalPage
      signedIn={(await getViewerId()) !== null}
      kicker="TERMS OF SERVICE"
      title="Terms of service"
      lede={`The rules for using ${APP_NAME}, in plain language. Where we haven't settled the details yet, you'll see a placeholder.`}
      sections={TERMS_SECTIONS}
      other={{ href: "/privacy", label: "Privacy policy" }}
    />
  );
}
