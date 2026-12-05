import type { Metadata } from "next";
import { Suspense } from "react";
import { GamePlaceholder } from "@/components/games/GamePlaceholder";

export const metadata: Metadata = { title: "Print board" };

/** A game's Print board, a placeholder until Print is built (Jed, Dec 5: the post-game page links here now). */
export default function PrintPage({ params }: PageProps<"/games/[id]/print">) {
  return (
    <Suspense fallback={null}>
      <GamePlaceholder title="Print board" params={params} />
    </Suspense>
  );
}
