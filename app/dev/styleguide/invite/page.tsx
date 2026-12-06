import type { Metadata } from "next";
import { Suspense } from "react";
import { InviteDemo } from "./InviteDemo";

export const metadata: Metadata = { title: "Sample Invite page: StatCast styleguide" };

// The host's Invite page with a made-up game (SPEC, Booth Partner Invite; Jed, Dec 6).
// ?state=new, email, sent, joined, remove, renew, full or ended shows its other looks.
// Reading the address is request data: under Cache Components it waits inside Suspense.
async function WithState({ searchParams }: { searchParams: PageProps<"/dev/styleguide/invite">["searchParams"] }) {
  const { state } = await searchParams;
  return <InviteDemo state={typeof state === "string" ? state : null} />;
}

export default function SampleInvitePage({ searchParams }: PageProps<"/dev/styleguide/invite">) {
  return (
    <Suspense fallback={null}>
      <WithState searchParams={searchParams} />
    </Suspense>
  );
}
