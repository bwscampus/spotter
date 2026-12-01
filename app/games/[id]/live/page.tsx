import type { Metadata } from "next";
import { connection } from "next/server";
import { LiveNamesGame } from "@/components/game/LiveNamesGame";
import { seatFor } from "@/lib/board/seat";
import type { Seat } from "@/lib/board/types";
import { MISSING_KEY_MESSAGE } from "@/lib/messages";
import { getViewer } from "@/lib/server/auth";
import { getAbout } from "@/lib/server/repo/account";

export const metadata: Metadata = { title: "Live board" };

/**
 * The seat decides what an open box shows (a PA announcer gets number, name
 * and pronunciation only). It is read here, once, when the page opens. If it
 * can't be read the board still opens, as play-by-play: a game is never held
 * up for a setting.
 */
async function readSeat(): Promise<Seat> {
  try {
    const viewer = await getViewer();
    if (!viewer.user) return "pbp";
    return seatFor((await getAbout(viewer.user.id)).roles);
  } catch {
    return "pbp";
  }
}

/**
 * The live board. The game itself is in this browser (lib/game/snapshot.ts);
 * with none saved there, the board sends you home rather than show an empty
 * screen with nothing to listen for.
 */
export default async function LiveBoardPage({ params }: { params: Promise<{ id: string }> }) {
  // Read the env at request time, not build time, so adding the key and
  // restarting is always reflected.
  await connection();
  const { id } = await params;
  const hasApiKey = Boolean(process.env.DEEPGRAM_API_KEY?.trim());
  if (!hasApiKey) console.error(`[Spotter] ${MISSING_KEY_MESSAGE}`);

  // Only this boolean reaches the browser. The key itself never does.
  return <LiveNamesGame hasApiKey={hasApiKey} gameId={id} seat={await readSeat()} />;
}
