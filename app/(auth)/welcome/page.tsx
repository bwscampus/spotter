import type { Metadata } from "next";
import { Suspense } from "react";
import { Welcome } from "@/components/onboarding/Welcome";
import { isInviteNext, safeNext } from "@/lib/nav";
import { getViewer } from "@/lib/server/auth";

export const metadata: Metadata = { title: "Welcome" };

// The account and the address are request data: under Cache Components they're read inside Suspense.
async function WithAccount({ searchParams }: { searchParams: PageProps<"/welcome">["searchParams"] }) {
  const [{ next }, viewer] = await Promise.all([searchParams, getViewer()]);
  const goTo = safeNext(Array.isArray(next) ? next[0] : next);
  return <Welcome initialName={viewer.user?.name ?? ""} next={goTo} nameOnly={isInviteNext(goTo)} />;
}

/**
 * Onboarding screen 1 (SPEC, User Onboarding). proxy.ts sends a laptop here
 * before its first signed-in page, and sends anyone who has answered or skipped
 * it straight on. No header (Jed, Dec 2).
 */
export default function WelcomePage({ searchParams }: PageProps<"/welcome">) {
  return (
    <main className="flex flex-1 items-center justify-center px-gutter py-12">
      <Suspense fallback={null}>
        <WithAccount searchParams={searchParams} />
      </Suspense>
    </main>
  );
}
