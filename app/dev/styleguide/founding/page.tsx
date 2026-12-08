import type { Metadata } from "next";
import { Suspense } from "react";
import { FoundingDemo } from "./FoundingDemo";

export const metadata: Metadata = { title: "Sample Founding Announcer pages: StatCast styleguide" };

// /join, its confirmation, the Home notice and /admin/codes, with made-up codes (Jed, Dec 7).
// ?state=code (default), unknown, used, limit, confirmed, home, admin, admin-empty
async function WithState({ searchParams }: { searchParams: PageProps<"/dev/styleguide/founding">["searchParams"] }) {
  const { state } = await searchParams;
  return <FoundingDemo state={typeof state === "string" ? state : null} />;
}

export default function SampleFoundingPage({ searchParams }: PageProps<"/dev/styleguide/founding">) {
  return (
    <Suspense fallback={null}>
      <WithState searchParams={searchParams} />
    </Suspense>
  );
}
