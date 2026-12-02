import type { Metadata } from "next";
import { Suspense } from "react";
import { HowHeard } from "@/components/onboarding/HowHeard";
import { safeNext } from "@/lib/nav";

export const metadata: Metadata = { title: "How you heard about us" };

// The address is request data: under Cache Components it's read inside Suspense.
async function WithNext({ searchParams }: { searchParams: PageProps<"/welcome/how-heard">["searchParams"] }) {
  const { next } = await searchParams;
  return <HowHeard next={safeNext(Array.isArray(next) ? next[0] : next)} />;
}

/**
 * Onboarding screen 2 (SPEC, User Onboarding). Screen 1's Continue comes here;
 * proxy.ts sends a laptop back here until it's answered or skipped, and on to
 * `next` once it is. No header, like screen 1.
 */
export default function HowHeardPage({ searchParams }: PageProps<"/welcome/how-heard">) {
  return (
    <main className="flex flex-1 items-center justify-center px-gutter py-12">
      <Suspense fallback={null}>
        <WithNext searchParams={searchParams} />
      </Suspense>
    </main>
  );
}
