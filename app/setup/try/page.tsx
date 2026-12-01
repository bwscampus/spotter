import type { Metadata } from "next";
import { connection } from "next/server";
import { PracticeGame } from "@/components/game/PracticeGame";
import { pageUser } from "@/lib/server/pageUser";

export const metadata: Metadata = { title: "Practice" };

/**
 * The practice board: read three made-up names out loud and watch their boxes
 * open. Build phase 5 puts the rest of setup around it; until then it stands
 * on its own. Signed-in accounts only, because the mic needs a speech token.
 */
export default async function PracticePage() {
  await connection();
  // Not sent through "About you" first: this page is part of setup itself.
  await pageUser({ onboarding: "skip" });
  return <PracticeGame hasApiKey={Boolean(process.env.DEEPGRAM_API_KEY?.trim())} nextHref="/games/new" nextLabel="Set up your real game" />;
}
