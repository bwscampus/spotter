import type { Metadata } from "next";
import { LegalPage } from "@/components/site/LegalPage";
import { termsSections } from "@/components/site/legal/termsText";

export const metadata: Metadata = { title: "Terms" };

export default function TermsPage() {
  return (
    <LegalPage title="Terms" lede="The short set of rules for using StatCast." sections={termsSections()} other={{ href: "/privacy", label: "Privacy" }} />
  );
}
