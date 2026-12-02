import type { Metadata } from "next";
import { Suspense } from "react";
import { Roster } from "@/components/onboarding/Roster";
import { safeNext } from "@/lib/nav";

export const metadata: Metadata = { title: "Your first roster" };

// The address is request data: under Cache Components it's read inside Suspense.
async function WithNext({ searchParams }: { searchParams: PageProps<"/welcome/roster">["searchParams"] }) {
  const { next } = await searchParams;
  return <Roster next={safeNext(Array.isArray(next) ? next[0] : next)} />;
}

/**
 * Onboarding screen 3 (SPEC, User Onboarding): upload the first roster and see
 * its board. proxy.ts sends a laptop here after screen 2 until a team is made
 * or this screen's Not now is pressed. No header, like screens 1 and 2.
 */
export default function RosterPage({ searchParams }: PageProps<"/welcome/roster">) {
  return (
    <main className="flex flex-1 items-center justify-center px-gutter py-16">
      <Suspense fallback={null}>
        <WithNext searchParams={searchParams} />
      </Suspense>
    </main>
  );
}
