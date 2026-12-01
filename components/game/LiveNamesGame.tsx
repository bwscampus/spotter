"use client";

import { useRouter } from "next/navigation";
import { useEffect, useMemo, useSyncExternalStore } from "react";
import { BoothControls } from "@/components/booth/BoothControls";
import { BoothStatus } from "@/components/booth/BoothStatus";
import { LiveScreen } from "@/components/live/LiveScreen";
import type { Seat } from "@/lib/board/types";
import { BoothLink } from "@/lib/booth/link";
import { getGameSnapshot, getServerGameSnapshot, readGameSnapshot, subscribeGameSnapshot } from "@/lib/game/snapshot";
import { DEFAULT_CHOICES, templateForSport, type BoardChoices } from "@/lib/setup/choices";
import { useLiveGate } from "./useLiveGate";

// =============================================================================
// The live screen's composition root, at /games/[id]/live.
//
// Booth partners (Nov 15): it opens the game's live connection to the other
// laptops in its booth (lib/booth/link.ts) and hands the live screen the
// bridge, a status line and the host's controls for the Game menu. The card
// path never imports the network side.
//
// The game itself lives in this browser (lib/game/snapshot.ts), so the address
// only has to agree with it: another game's address goes to the game that is
// open here, and with none open the live screen sends you home.
// =============================================================================

/** Where a game's live board is. */
export function liveHref(gameId: string): string {
  return `/games/${encodeURIComponent(gameId)}/live`;
}

export function LiveNamesGame({
  hasApiKey,
  gameId,
  seat,
  choices = DEFAULT_CHOICES,
}: {
  hasApiKey: boolean;
  gameId: string;
  seat: Seat;
  /** The account's own board choices from setup. The sport's defaults when left out. */
  choices?: Pick<BoardChoices, "footballTemplate" | "basketballTemplate" | "homeSide">;
}) {
  const router = useRouter();
  const allowed = useLiveGate();
  const game = useSyncExternalStore(subscribeGameSnapshot, getGameSnapshot, getServerGameSnapshot);
  const boothId = game?.booth?.gameId ?? null;
  const boothRole = game?.booth?.role ?? null;
  // One connection per booth, kept across Refresh rosters (a new snapshot, the same booth).
  const booth = useMemo(() => (boothId && boothRole ? new BoothLink(boothId, boothRole) : null), [boothId, boothRole]);
  useEffect(() => {
    if (!booth) return;
    booth.start();
    return () => booth.stop();
  }, [booth]);

  // The address names one game and this browser has another open: go to the open one.
  useEffect(() => {
    const open = readGameSnapshot();
    if (open && open.gameId !== gameId) router.replace(liveHref(open.gameId));
  }, [gameId, router]);

  if (!allowed) return null;

  return (
    <LiveScreen
      hasApiKey={hasApiKey}
      seat={seat}
      template={templateForSport(choices, game?.sport ?? null)}
      homeSide={choices.homeSide}
      booth={booth ?? undefined}
      boothStatus={booth ? <BoothStatus booth={booth} /> : undefined}
      boothMenu={booth && boothRole === "host" ? <BoothControls gameId={booth.gameId} /> : undefined}
    />
  );
}
