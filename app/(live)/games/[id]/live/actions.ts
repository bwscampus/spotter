"use server";

import { headers } from "next/headers";
import { cleanOrder } from "@/lib/live/prep/order";
import { cleanTally } from "@/lib/recap/clean";
import { readSession } from "@/lib/server/auth";
import { SWITCHED_OFF_NOTE } from "@/lib/usage/limits";
import { publish } from "@/lib/server/booth/bus";
import { hostWithPartners } from "@/lib/server/repo/booth";
import { endGame } from "@/lib/server/repo/games";
import { saveBoardLayout, saveBoardOrder, saveNamePick } from "@/lib/server/repo/live";
import { recapHref } from "@/lib/startGame";
import { recordGameEndedLater } from "@/lib/server/events";

export type EndResult = { ok: true; goTo: string } | { ok: false; message: string };

/** End game, after its one check (Phase 5, Jed, Dec 3): the game is over and moves to Completed, its counts are saved for the recap, and the post-game page is next. */
export async function endLiveGame(gameId: string, tally?: unknown): Promise<EndResult> {
  try {
    const user = await readSession(await headers());
    if (!user) return { ok: false, message: "You're signed out. Sign in again, then end the game." };
    if (!user.approved) return { ok: false, message: SWITCHED_OFF_NOTE };
    // The laptop's counts for the recap (Jed, Dec 5): ids and whole numbers, checked here. Counts that can't be read still end the game.
    const counts = cleanTally(tally);
    if (!(await endGame(user.id, String(gameId), counts))) return { ok: false, message: "That game isn't in your account anymore." };
    recordGameEndedLater(user.id, String(gameId), counts);
    // Partners' boards hear it at once (Jed, Dec 6: "Dana Reyes ended the game.").
    const host = await hostWithPartners(user.id, String(gameId));
    if (host) publish(String(gameId), { type: "ended", by: host }, { except: user.id });
    return { ok: true, goTo: recapHref(String(gameId)) };
  } catch {
    console.error("end_game_failed");
    return { ok: false, message: "The game didn't end. Check your connection and try again." };
  }
}

/** The board this sport opens with from now on: the one just picked or switched to. False when it didn't save (the board still switches). */
export async function rememberLayout(sport: string, key: string): Promise<boolean> {
  try {
    const user = await readSession(await headers());
    if (!user?.approved) return false;
    return await saveBoardLayout(user.id, String(sport), String(key));
  } catch {
    console.error("board_layout_not_saved");
    return false;
  }
}

/**
 * A pick made live (Jed, Dec 3): two × presses on one of two players who opened
 * together on a shared name mean "don't open this one", so `keep` opens on the
 * name alone from now on. The board already follows it; this only saves it,
 * off the voice path. False when it didn't save.
 */
export async function pickName(gameId: string, keep: string[], group: string[]): Promise<boolean> {
  try {
    const user = await readSession(await headers());
    if (!user?.approved) return false;
    if (!Array.isArray(keep) || !Array.isArray(group)) return false;
    return await saveNamePick(user.id, String(gameId), keep.map(String), group.map(String));
  } catch {
    console.error("name_pick_not_saved");
    return false;
  }
}

/** The order the announcer dragged a team's players into (Jed, Dec 22), saved after the drop and never on the voice path. False when it didn't save. */
export async function saveOrder(gameId: string, side: string, order: unknown): Promise<boolean> {
  try {
    const user = await readSession(await headers());
    const clean = cleanOrder(order);
    if (!user?.approved || !clean || (side !== "home" && side !== "away")) return false;
    return await saveBoardOrder(user.id, String(gameId), side, clean);
  } catch {
    console.error("board_order_not_saved");
    return false;
  }
}
