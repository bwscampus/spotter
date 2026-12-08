import type { Metadata } from "next";
import { Suspense } from "react";
import { MicDemo } from "./MicDemo";

export const metadata: Metadata = { title: "Turning on the mic: StatCast styleguide" };

// Our own screen before the browser's mic prompt, and the blocked-mic help
// (SPEC, Live Screen; Jed, Dec 6), over the live board with the practice teams.
// ?state=ask (default) or blocked; ?browser=chrome (default), edge or safari.
export default function MicMockupPage() {
  return (
    <Suspense fallback={null}>
      <MicDemo />
    </Suspense>
  );
}
