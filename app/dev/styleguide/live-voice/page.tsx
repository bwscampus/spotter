import type { Metadata } from "next";
import { Suspense } from "react";
import { VoiceDemo } from "./VoiceDemo";

export const metadata: Metadata = { title: "Live board with voice: StatCast styleguide" };

// The live board as voice opens it (Phase 5, voice mockups): up to three open
// tiles, the newest outlined, shared names, scoring stats first, the
// listening light and the "Not hearing anything" notice. Made-up teams.
export default function LiveVoiceMockupPage() {
  return (
    <Suspense fallback={null}>
      <VoiceDemo />
    </Suspense>
  );
}
