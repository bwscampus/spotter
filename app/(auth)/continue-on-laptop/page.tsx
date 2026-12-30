import type { Metadata } from "next";
import { Suspense } from "react";
import { ContinueOnLaptopPage } from "@/components/auth/ContinueOnLaptopPage";
import { safeNext } from "@/lib/nav";
import { getViewer } from "@/lib/server/auth";

export const metadata: Metadata = { title: "Continue on your laptop" };

/** The site's own address, for the plain link Copy link and the reminder hold (never a sign-in link). */
const siteUrl = () => process.env.APP_URL?.trim() || "http://localhost:3000";

async function ForViewer({ searchParams }: { searchParams: PageProps<"/continue-on-laptop">["searchParams"] }) {
  const [params, viewer] = await Promise.all([searchParams, getViewer()]);
  const next = safeNext(Array.isArray(params.next) ? params.next[0] : params.next);
  // proxy.ts signs a visitor in before this page; a session that ended in between shows nothing here.
  if (!("user" in viewer) || !viewer.user) return null;
  return <ContinueOnLaptopPage email={viewer.user.email} next={next} pageUrl={new URL(next, siteUrl()).toString()} again={params.again === "1"} />;
}

/** The phone's page after signing in (Jed, Dec 2): the laptop email, Copy link, a reminder, and Look around. */
export default function ContinueOnLaptopRoute({ searchParams }: PageProps<"/continue-on-laptop">) {
  return (
    <main className="flex flex-1 items-center justify-center px-gutter py-block">
      <Suspense>
        <ForViewer searchParams={searchParams} />
      </Suspense>
    </main>
  );
}
