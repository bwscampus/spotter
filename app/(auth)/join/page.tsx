import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import { JoinCode } from "@/components/founding/JoinCode";
import { normalizeCode } from "@/lib/founding";
import { safeNext } from "@/lib/nav";
import { submitCode } from "./actions";

export const metadata: Metadata = { title: "Redeem your free lifetime code", robots: { index: false, follow: false } };

// The address is request data: under Cache Components it waits inside Suspense.
async function WithAddress({ searchParams }: { searchParams: PageProps<"/join">["searchParams"] }) {
  await connection();
  const params = await searchParams;
  const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);
  const next = safeNext(one(params.next));
  return <JoinCode initialCode={normalizeCode(one(params.c) ?? "") ?? ""} next={next} submit={submitCode} />;
}

/**
 * /join: the page on a Founding Announcer card (Jed, Dec 7). Public: a visitor who isn't signed in
 * types the code first and signs in after. /join/<token> (a booth partner's invite) is the page beside it.
 */
export default function JoinCodePage({ searchParams }: PageProps<"/join">) {
  return (
    <Suspense fallback={null}>
      <WithAddress searchParams={searchParams} />
    </Suspense>
  );
}
