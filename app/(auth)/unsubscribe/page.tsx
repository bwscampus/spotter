import type { Metadata } from "next";
import { Suspense } from "react";
import { Unsubscribe } from "@/components/notifications/Unsubscribe";
import { readUnsubscribeToken } from "@/lib/server/unsubscribe";

export const metadata: Metadata = { title: "Email settings", robots: { index: false } };

async function FromLink({ searchParams }: { searchParams: PageProps<"/unsubscribe">["searchParams"] }) {
  const params = await searchParams;
  const token = Array.isArray(params.t) ? params.t[0] : params.t;
  const named = token ? readUnsubscribeToken(token) : null;
  return <Unsubscribe token={named ? (token as string) : ""} kind={named?.kind ?? null} on={params.on === "1"} />;
}

/** Where an email's "Turn off …" link lands, signed out (Jed, Dec 6: one click turns that kind of email off). */
export default function UnsubscribePage({ searchParams }: PageProps<"/unsubscribe">) {
  return (
    <main className="flex flex-1 items-center justify-center px-gutter py-block">
      <Suspense>
        <FromLink searchParams={searchParams} />
      </Suspense>
    </main>
  );
}
