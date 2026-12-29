import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import { ContinueOnLaptop } from "@/components/auth/ContinueOnLaptop";
import { PageFrame } from "@/components/shell/PageFrame";

export const metadata: Metadata = { title: "Sample continue on laptop: StatCast styleguide" };

// Rendered per visit, like the real page: its reminder reads the clock, which
// Cache Components won't allow in a prerendered shell.
async function PerVisit() {
  await connection();
  return <ContinueOnLaptop email="dana.reyes@example.com" pageUrl="https://test.thestatcast.com/home" lookAroundHref="/dev/styleguide/phone-home" />;
}

// The phone's page after signing in, with a fake account.
export default function SampleContinuePage() {
  return (
    <PageFrame>
      <main className="flex flex-1 items-center justify-center px-gutter py-block">
        <Suspense fallback={null}>
          <PerVisit />
        </Suspense>
      </main>
    </PageFrame>
  );
}
