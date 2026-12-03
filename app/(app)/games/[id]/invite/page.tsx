import type { Metadata } from "next";
import { Suspense } from "react";
import { GamePlaceholder } from "@/components/games/GamePlaceholder";

export const metadata: Metadata = { title: "Invite" };

/** A scheduled game's Invite, a placeholder until its phase builds it (Jed, Dec 2). */
export default function InvitePage({ params }: PageProps<"/games/[id]/invite">) {
  return (
    <Suspense fallback={null}>
      <GamePlaceholder title="Invite" params={params} />
    </Suspense>
  );
}
