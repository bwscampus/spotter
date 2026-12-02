import type { Metadata } from "next";
import { Suspense } from "react";
import { StartGameDemo } from "./StartGameDemo";

export const metadata: Metadata = { title: "Sample Start game: StatCast styleguide" };

// Where Start game goes until the live board exists. ?home=&away=&neutral=1 with the sample teams' ids.
export default function SampleStartGamePage() {
  return (
    <Suspense fallback={null}>
      <StartGameDemo />
    </Suspense>
  );
}
