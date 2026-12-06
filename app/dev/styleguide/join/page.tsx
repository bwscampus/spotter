import type { Metadata } from "next";
import { Suspense } from "react";
import { JoinDemo } from "./JoinDemo";

export const metadata: Metadata = { title: "Sample Join page: StatCast styleguide" };

// The page a booth partner's link opens, with a made-up game (SPEC, Booth Partner Invite; Jed, Dec 6).
// ?state=signed-out, signed-in, phone, phone-in, no-name, full, ended, removed or bad shows its other looks.
// Reading the address is request data: under Cache Components it waits inside Suspense.
async function WithState({ searchParams }: { searchParams: PageProps<"/dev/styleguide/join">["searchParams"] }) {
  const { state } = await searchParams;
  return <JoinDemo state={typeof state === "string" ? state : null} />;
}

export default function SampleJoinPage({ searchParams }: PageProps<"/dev/styleguide/join">) {
  return (
    <Suspense fallback={null}>
      <WithState searchParams={searchParams} />
    </Suspense>
  );
}
