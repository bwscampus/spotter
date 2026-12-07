import type { Metadata } from "next";
import { connection } from "next/server";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { PrintScreen } from "@/components/print/PrintScreen";
import { getViewer } from "@/lib/server/auth";
import { footerOptional } from "@/lib/server/repo/account";
import { getPrintGame } from "@/lib/server/repo/print";

export const metadata: Metadata = { title: "Print" };

async function Print({ params }: { params: PageProps<"/games/[id]/print">["params"] }) {
  await connection();
  const [{ id }, viewer] = await Promise.all([params, getViewer()]);
  // Another account's game, a partner's copy, or one whose team is gone: not found.
  const [game, optional] = viewer.user ? await Promise.all([getPrintGame(viewer.user.id, id), footerOptional(viewer.user.id)]) : [null, false];
  if (!game) notFound();
  return <PrintScreen game={game} footerOptional={optional} />;
}

/**
 * A game's Print page (SPEC, Print and Sharing; Jed, Dec 6): the announcer's own
 * board, the classic spotting board, or the partner sheet, on 11x17 or 8.5x11,
 * and Print. Reached from a scheduled game in Games and from the post-game page.
 */
export default function PrintPage({ params }: PageProps<"/games/[id]/print">) {
  return (
    <Suspense fallback={null}>
      <Print params={params} />
    </Suspense>
  );
}
