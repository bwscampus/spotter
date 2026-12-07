import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import { LegalPage } from "@/components/site/LegalPage";
import { PRIVACY_SHORT, privacySections } from "@/components/site/legal/privacyText";
import { contactAddress } from "@/lib/site";

export const metadata: Metadata = { title: "Privacy" };

// The inbox comes from the server's environment, read per request.
async function Privacy() {
  await connection();
  return (
    <LegalPage
      title="Privacy"
      lede="What StatCast keeps, why, who else sees it, and how to delete it. In plain words."
      short={PRIVACY_SHORT}
      sections={privacySections(contactAddress())}
      other={{ href: "/terms", label: "Terms" }}
    />
  );
}

export default function PrivacyPage() {
  return (
    <Suspense fallback={null}>
      <Privacy />
    </Suspense>
  );
}
