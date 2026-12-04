import type { Metadata } from "next";
import { Suspense } from "react";
import { PickDemo } from "./PickDemo";

export const metadata: Metadata = { title: "Board picker mockup: StatCast styleguide" };

// The one-time board picker for a sport: ?sport=basketball|football|...
export default function BoardPickerMockupPage() {
  return (
    <Suspense fallback={null}>
      <PickDemo />
    </Suspense>
  );
}
