import type { Metadata } from "next";
import { Suspense } from "react";
import { GamePlaceholder } from "@/components/games/GamePlaceholder";

export const metadata: Metadata = { title: "Mic check" };

/** A scheduled game's Mic check, a placeholder until its phase builds it (Jed, Dec 2). */
export default function MicCheckPage({ params }: PageProps<"/games/[id]/mic-check">) {
  return (
    <Suspense fallback={null}>
      <GamePlaceholder title="Mic check" params={params} />
    </Suspense>
  );
}
