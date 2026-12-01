import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getViewer } from "@/lib/server/auth";
import { LiveSections } from "./LiveSections";
import { StaticSections } from "./StaticSections";

// =============================================================================
// /dev/components: every shared component of the new look, in every state, on
// one page, so the pieces can be checked before any screen is built from them.
//
// Admins only. Anyone else gets "not found", the same as a page that doesn't
// exist. All the data on it is made up (Valley Ridge, Harbor Prep, Mesa Verde).
// =============================================================================

export const metadata: Metadata = { title: "Components", robots: { index: false } };

export default async function ComponentsPage() {
  const viewer = await getViewer();
  // Outside any try: notFound() works by throwing.
  if (!viewer.user?.isAdmin) notFound();

  return (
    <div className="sb min-h-screen bg-sb-paper pb-24">
      <div className="border-b-2 border-sb-ink bg-sb-ink px-8 py-4 text-sb-paper">
        <h1 className="m-0 font-sb-cond text-[28px] font-bold leading-none">COMPONENTS</h1>
        <p className="mt-1 mb-0 font-sb-mono text-[13px]">Every shared piece of the new look, in every state. Made-up data only.</p>
      </div>
      <StaticSections />
      <LiveSections />
    </div>
  );
}
