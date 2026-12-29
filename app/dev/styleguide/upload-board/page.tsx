import type { Metadata } from "next";
import { Suspense } from "react";
import { UploadBoardDemo } from "./UploadBoardDemo";

export const metadata: Metadata = { title: "An uploaded board: StatCast styleguide" };

// Jed, Dec 26: any saved board layout on the real live screen, with the made-up teams of the approved designs.
export default function UploadBoardPage() {
  return (
    <Suspense fallback={null}>
      <UploadBoardDemo />
    </Suspense>
  );
}
