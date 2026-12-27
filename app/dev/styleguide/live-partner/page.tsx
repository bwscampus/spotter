import type { Metadata } from "next";
import { Suspense } from "react";
import { PartnerDemo } from "./PartnerDemo";

export const metadata: Metadata = { title: "Sample live board with a booth partner: StatCast styleguide" };

// The live board with a booth partner (SPEC, Booth Partner Invite; Jed, Dec 6), with made-up teams.
// ?state=joined, left, partner, ended or removed shows each look.
// Reading the address is request data: under Cache Components it waits inside Suspense.
async function WithState({ searchParams }: { searchParams: PageProps<"/dev/styleguide/live-partner">["searchParams"] }) {
  const { state } = await searchParams;
  return <PartnerDemo state={typeof state === "string" ? state : null} />;
}

export default function SamplePartnerBoardPage({ searchParams }: PageProps<"/dev/styleguide/live-partner">) {
  return (
    <Suspense fallback={null}>
      <WithState searchParams={searchParams} />
    </Suspense>
  );
}
