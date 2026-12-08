import type { Metadata } from "next";
import { Suspense } from "react";
import { SheetDemo } from "./SheetDemo";

export const metadata: Metadata = { title: "Your own sheet: StatCast styleguide" };

async function WithOpen({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  return <SheetDemo open={Boolean((await searchParams).open)} />;
}

// Jed, Dec 7: an uploaded sheet drawn as itself. Mockup, made-up teams.
export default function SheetMockupPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  return (
    <Suspense fallback={null}>
      <WithOpen searchParams={searchParams} />
    </Suspense>
  );
}
