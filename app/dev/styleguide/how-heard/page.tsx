import type { Metadata } from "next";
import { PageFrame } from "@/components/shell/PageFrame";
import { HowHeardDemo } from "./HowHeardDemo";

export const metadata: Metadata = { title: "Sample onboarding screen 2: StatCast styleguide" };

// Onboarding screen 2 with a fake save.
export default function SampleHowHeardPage() {
  return (
    <PageFrame>
      <main className="flex flex-1 items-center justify-center px-gutter py-12">
        <HowHeardDemo />
      </main>
    </PageFrame>
  );
}
