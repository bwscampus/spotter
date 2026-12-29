import type { Metadata } from "next";
import { Suspense } from "react";
import { CreateGameDemo } from "./CreateGameDemo";

export const metadata: Metadata = { title: "Sample Create game: StatCast styleguide" };

// Create Game with made-up teams. ?state=picked|schedule|neutral|sports|none opens on that view.
export default function SampleCreateGamePage() {
  return (
    <Suspense fallback={null}>
      <CreateGameDemo />
    </Suspense>
  );
}
