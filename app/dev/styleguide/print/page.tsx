import type { Metadata } from "next";
import { Suspense } from "react";
import { PrintDemo } from "./PrintDemo";

export const metadata: Metadata = { title: "Sample Print page: StatCast styleguide" };

// The print screen with made-up games (SPEC, Print and Sharing; Jed, Dec 6).
// ?sport=basketball|football  &kind=mine|classic|partner  &size=tabloid|letter  &layout=a|b|c|none  &roster=N (every team padded to N players, to check the longest rosters fit)
// Reading the address is request data: under Cache Components it waits inside Suspense.
async function WithState({ searchParams }: { searchParams: PageProps<"/dev/styleguide/print">["searchParams"] }) {
  const { sport, kind, size, layout, roster } = await searchParams;
  const one = (value: string | string[] | undefined) => (typeof value === "string" ? value : null);
  return <PrintDemo sport={one(sport)} kind={one(kind)} size={one(size)} layout={one(layout)} pad={Number(one(roster)) || 0} />;
}

export default function SamplePrintPage({ searchParams }: PageProps<"/dev/styleguide/print">) {
  return (
    <Suspense fallback={null}>
      <WithState searchParams={searchParams} />
    </Suspense>
  );
}
