"use server";

import { headers } from "next/headers";
import { publish } from "@/lib/server/booth/bus";
import { readSession } from "@/lib/server/auth";
import { boothRole, leaveGame } from "@/lib/server/repo/booth";

type EndResult = { ok: true; goTo: string } | { ok: false; message: string };

/** A partner's Leave game (Jed, Dec 6): their place in the booth ends, their board becomes a completed game, and the host hears they left. */
export async function leaveBooth(gameId: string): Promise<EndResult> {
  try {
    const user = await readSession(await headers());
    if (!user) return { ok: false, message: "You're signed out. Sign in again, then leave the game." };
    const id = String(gameId);
    const role = await boothRole(user.id, id);
    // Only someone who was still in the game is news: a removed partner's old tab says nothing.
    const left = await leaveGame(user.id, id);
    if (left && role?.role === "partner") publish(id, { type: "left", name: role.name }, { except: user.id });
    return { ok: true, goTo: "/games" };
  } catch {
    console.error("booth_leave_failed");
    return { ok: false, message: "That didn't work. Check your connection and try again." };
  }
}

/** A partner's two × presses change nothing saved: name picks are the host's (TECH_RULES 7: the partner's read is read-only). */
export async function partnerPick(): Promise<boolean> {
  return false;
}
