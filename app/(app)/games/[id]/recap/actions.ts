"use server";

import { headers } from "next/headers";
import { cleanPlayerEdit } from "@/lib/players";
import { cleanScore } from "@/lib/recap/score";
import { readSession } from "@/lib/server/auth";
import { recordLater } from "@/lib/server/events";
import { updatePlayer } from "@/lib/server/repo/players";
import { saveFinalScore, teachHeardAs } from "@/lib/server/repo/recap";

// The Post-Game Screen's three saves (SPEC; Jed, Dec 5). Each is the signed-in
// account's own game or player, or it isn't found. Each resolves false when
// nothing was saved; the page says so. Logs carry a code, never a name, a
// score or a spelling (TECH_RULES 4).

async function approvedUser(): Promise<string | null> {
  const user = await readSession(await headers());
  return user?.approved ? user.id : null;
}

/** The final score, in the page's order, or both null to take it away. */
export async function saveScore(gameId: string, first: number | null, second: number | null): Promise<boolean> {
  try {
    const owner = await approvedUser();
    const change = cleanScore(first, second);
    if (!owner || !change) return false;
    return await saveFinalScore(owner, String(gameId), change);
  } catch {
    console.error("final_score_not_saved");
    return false;
  }
}

/**
 * "Teach it as …": the one thing from the browser's game log that leaves the
 * laptop (TECH_RULES), and only because the announcer tapped it. The spelling
 * is saved on the player and nowhere else.
 */
export async function teach(gameId: string, playerId: string, heard: string): Promise<boolean> {
  try {
    const owner = await approvedUser();
    if (!owner || typeof heard !== "string") return false;
    const taught = (await teachHeardAs(owner, String(gameId), String(playerId), heard)).ok;
    if (taught) recordLater(owner, "pronunciation_fixed", { how: "teach" }, String(gameId));
    return taught;
  } catch {
    console.error("heard_as_not_saved");
    return false;
  }
}

/** How the announcer says a name, typed: the same save as the team page's pronunciation cell. */
export async function pronounce(teamId: string, playerId: string, pronunciation: string): Promise<boolean> {
  try {
    const owner = await approvedUser();
    const edit = cleanPlayerEdit({ pronunciation });
    if (!owner || !edit.ok || !edit.patch.pronunciation) return false;
    const saved = await updatePlayer(owner, String(teamId), String(playerId), { pronunciation: edit.patch.pronunciation });
    if (saved) recordLater(owner, "pronunciation_fixed", { how: "typed" });
    return saved;
  } catch {
    console.error("pronunciation_not_saved");
    return false;
  }
}
