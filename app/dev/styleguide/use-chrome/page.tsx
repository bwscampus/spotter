import type { Metadata } from "next";
import { UseChromeOrEdge } from "@/components/auth/UseChromeOrEdge";
import { PageFrame } from "@/components/shell/PageFrame";

export const metadata: Metadata = { title: "Sample Use Chrome or Edge: StatCast styleguide" };

// What Firefox and other laptop browsers see instead of sign-in and the app.
export default function SampleUseChromePage() {
  return (
    <PageFrame>
      <main className="flex flex-1 items-center justify-center px-gutter py-section">
        <UseChromeOrEdge />
      </main>
    </PageFrame>
  );
}
