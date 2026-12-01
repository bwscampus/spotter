import type { Metadata } from "next";
import { connection } from "next/server";
import { MicCheck } from "@/components/game/MicCheck";

export const metadata: Metadata = { title: "Mic check" };

/** The mic check before a game. Like the live board, the game itself is in this browser. */
export default async function MicCheckPage({ params }: { params: Promise<{ id: string }> }) {
  await connection();
  const { id } = await params;
  // Only this boolean reaches the browser. The key itself never does.
  return <MicCheck hasApiKey={Boolean(process.env.DEEPGRAM_API_KEY?.trim())} gameId={id} />;
}
