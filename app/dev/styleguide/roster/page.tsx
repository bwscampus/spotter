import type { Metadata } from "next";
import { Suspense } from "react";
import { PageFrame } from "@/components/shell/PageFrame";
import { RosterDemo } from "./RosterDemo";

export const metadata: Metadata = { title: "Sample onboarding screen 3: StatCast styleguide" };

// Onboarding screen 3 with fake reading and saving. ?state=reading|ask|board|failed opens on that view.
export default function SampleRosterPage() {
  return (
    <PageFrame>
      <main className="flex flex-1 items-center justify-center px-gutter py-16">
        <Suspense fallback={null}>
          <RosterDemo />
        </Suspense>
      </main>
    </PageFrame>
  );
}
