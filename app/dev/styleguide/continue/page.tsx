import type { Metadata } from "next";
import { ContinueOnLaptop } from "@/components/auth/ContinueOnLaptop";
import { PageFrame } from "@/components/shell/PageFrame";

export const metadata: Metadata = { title: "Sample continue on laptop: StatCast styleguide" };

// The phone's page after signing in, with a fake account.
export default function SampleContinuePage() {
  return (
    <PageFrame>
      <main className="flex flex-1 items-center justify-center px-gutter py-block">
        <ContinueOnLaptop email="dana.reyes@example.com" pageUrl="https://test.thestatcast.com/home" lookAroundHref="/dev/styleguide/phone-home" />
      </main>
    </PageFrame>
  );
}
