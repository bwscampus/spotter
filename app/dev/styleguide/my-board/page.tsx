import type { Metadata } from "next";
import { Suspense } from "react";
import { MyBoardDemo } from "./MyBoardDemo";

export const metadata: Metadata = { title: "Upload your own board: StatCast styleguide" };

// Upload your own template (SPEC; Jed, Dec 6 and 7: several, named, free; team colors
// always), with made-up boards. ?state=drop (default), reading, preview or
// failed; ?look=1 (default) or 2 shows a second old board's look.
export default function MyBoardMockupPage() {
  return (
    <Suspense fallback={null}>
      <MyBoardDemo />
    </Suspense>
  );
}
