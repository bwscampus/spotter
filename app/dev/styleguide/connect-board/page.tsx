import type { Metadata } from "next";
import { Suspense } from "react";
import { ConnectBoardDemo } from "./ConnectBoardDemo";

export const metadata: Metadata = { title: "Upload your board, with changes: StatCast styleguide" };

// Jed, Dec 28: click any box and comment, or say something general, then redo
// the board; and pick one of our designs with no board to upload. Fake data.
// ?state=drop (default), designs, preview, note, notes, redoing or redone.
export default function ConnectBoardMockupPage() {
  return (
    <Suspense fallback={null}>
      <ConnectBoardDemo />
    </Suspense>
  );
}
