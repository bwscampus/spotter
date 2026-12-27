import type { Metadata } from "next";
import { Suspense } from "react";
import { PageFrame } from "@/components/shell/PageFrame";
import { UnsubscribeDemo } from "./UnsubscribeDemo";

export const metadata: Metadata = { title: "Sample unsubscribe page: StatCast styleguide" };

// Where an email's one-click "Turn off" link lands, signed out (Jed, Dec 6).
export default function SampleUnsubscribePage() {
  return (
    <PageFrame>
      <main className="flex flex-1 items-center justify-center px-gutter py-block">
        <Suspense fallback={null}>
          <UnsubscribeDemo />
        </Suspense>
      </main>
    </PageFrame>
  );
}
