import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import { Teams, type ForGame } from "@/components/teams/Teams";
import { getViewer } from "@/lib/server/auth";
import { listTeams } from "@/lib/server/repo/teams";
import { drawnAt } from "@/lib/teams";

export const metadata: Metadata = { title: "Teams" };

const one = (value: string | string[] | undefined) => (typeof value === "string" ? value : undefined);

/** `?create=home|away` (with the game's other picks): Create Game's "Upload a new team" (Jed, Dec 2). `?create=team`: Home's Create a team. */
function forGameFrom(params: Record<string, string | string[] | undefined>): ForGame | null {
  const slot = one(params.create);
  if (slot === "team") return { slot: null, query: "" };
  if (slot !== "home" && slot !== "away") return null;
  const query = new URLSearchParams();
  for (const key of ["home", "away", "neutral"] as const) {
    const value = one(params[key]);
    if (value && key !== slot) query.set(key, value);
  }
  return { slot, query: query.toString() };
}

async function TeamsForViewer({ searchParams }: { searchParams: PageProps<"/teams">["searchParams"] }) {
  await connection();
  const viewer = await getViewer();
  // proxy.ts sends a signed-out visitor to sign-in first, so this is only a backstop.
  if (!viewer.user) return null;
  const [teams, params] = await Promise.all([listTeams(viewer.user.id), searchParams]);
  return <Teams teams={teams} now={drawnAt()} forGame={forGameFrom(params)} />;
}

/** The Teams tab (SPEC, Home Screen, "Teams"). */
export default function TeamsPage({ searchParams }: PageProps<"/teams">) {
  return (
    <main className="mx-auto w-full max-w-[1120px] flex-1 px-gutter pt-block pb-section">
      <Suspense fallback={<h1 className="text-hero font-light">Teams</h1>}>
        <TeamsForViewer searchParams={searchParams} />
      </Suspense>
    </main>
  );
}
