import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import { StartPlaceholder } from "@/components/game/StartPlaceholder";
import { Placeholder } from "@/components/shell/Placeholder";
import { getViewer } from "@/lib/server/auth";
import { getTeam } from "@/lib/server/repo/teams";
import { teamName } from "@/lib/teams";

export const metadata: Metadata = { title: "Game" };

const one = (value: string | string[] | undefined) => (typeof value === "string" ? value : "");

async function StartForViewer({ searchParams }: { searchParams: PageProps<"/games/start">["searchParams"] }) {
  await connection();
  const viewer = await getViewer();
  if (!viewer.user) return null;
  const params = await searchParams;
  const [home, away] = await Promise.all([getTeam(viewer.user.id, one(params.home)), getTeam(viewer.user.id, one(params.away))]);
  // Another account's team, or one that's gone, names nothing.
  if (!home || !away) return <Placeholder title="Game" />;
  return <StartPlaceholder home={teamName(home)} away={teamName(away)} neutral={one(params.neutral) === "1"} />;
}

/** Where Create Game's Start game goes until the live board is built (Jed, Dec 2). Nothing is saved. */
export default function StartGamePage({ searchParams }: PageProps<"/games/start">) {
  return (
    <Suspense fallback={null}>
      <StartForViewer searchParams={searchParams} />
    </Suspense>
  );
}
