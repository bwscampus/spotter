import type { Metadata } from "next";
import { connection } from "next/server";
import { LiveNamesGame } from "@/components/game/LiveNamesGame";
import { seatFor } from "@/lib/board/seat";
import type { Seat } from "@/lib/board/types";
import { MISSING_KEY_MESSAGE } from "@/lib/messages";
import { getViewer } from "@/lib/server/auth";
import { getAbout, getBoardChoices } from "@/lib/server/repo/account";
import { DEFAULT_CHOICES, type BoardChoices } from "@/lib/setup/choices";

export const metadata: Metadata = { title: "Live board" };

/**
 * How this account's board is set up: the seat (a PA announcer gets number,
 * name and pronunciation only), and the template and home side chosen in
 * setup. Read here, once, when the page opens. If it can't be read the board
 * still opens with the defaults: a game is never held up for a setting.
 */
async function readBoardSetup(): Promise<{ seat: Seat; choices: BoardChoices }> {
  try {
    const viewer = await getViewer();
    if (!viewer.user) return { seat: "pbp", choices: DEFAULT_CHOICES };
    const [about, choices] = await Promise.all([getAbout(viewer.user.id), getBoardChoices(viewer.user.id)]);
    return { seat: seatFor(about.roles), choices };
  } catch {
    return { seat: "pbp", choices: DEFAULT_CHOICES };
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
  const { seat, choices } = await readBoardSetup();
  return (
    <LiveNamesGame
      hasApiKey={hasApiKey}
      gameId={id}
      seat={seat}
      choices={{ footballTemplate: choices.footballTemplate, basketballTemplate: choices.basketballTemplate, homeSide: choices.homeSide }}
    />
  );
}
