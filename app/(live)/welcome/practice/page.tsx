import type { Metadata } from "next";
import { Suspense } from "react";
import { Practice } from "@/components/onboarding/Practice";
import { safeNext } from "@/lib/nav";
import { finishPracticeStep } from "./actions";

export const metadata: Metadata = { title: "Try it" };

// The address is request data: under Cache Components it's read inside Suspense.
async function WithNext({ searchParams }: { searchParams: PageProps<"/welcome/practice">["searchParams"] }) {
  const { next } = await searchParams;
  return <Practice next={safeNext(Array.isArray(next) ? next[0] : next)} finish={finishPracticeStep} />;
}

/**
 * The practice step (Jed, Dec 6): after screen 2, before screen 3. The whole
 * window is the board, like the live screen, so it sits in the (live) group;
 * proxy.ts sends a laptop here until it's finished or skipped.
 */
export default function PracticePage({ searchParams }: PageProps<"/welcome/practice">) {
  return (
    <Suspense fallback={null}>
      <WithNext searchParams={searchParams} />
    </Suspense>
  );
}
