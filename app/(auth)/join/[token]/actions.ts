"use server";

import { headers } from "next/headers";
import { isLinkToken } from "@/lib/server/booth/link";
import { readSession } from "@/lib/server/auth";
import { recordLater } from "@/lib/server/events";
import { joinByLink } from "@/lib/server/repo/booth";
import { partnerBoardHref } from "@/lib/startGame";

/** Join the game: a seat (one of two) and the partner's own copy of the game, then their board (SPEC, Booth Partner Invite). */
export async function joinGame(token: string): Promise<{ ok: true; goTo: string } | { ok: false }> {
  try {
    const user = await readSession(await headers());
    if (!user?.approved || !isLinkToken(token)) return { ok: false };
    const joined = await joinByLink(user.id, token);
    if (joined.status !== "ok") return { ok: false };
    recordLater(user.id, "partner_joined", {}, joined.gameId);
    return { ok: true, goTo: partnerBoardHref(joined.gameId) };
  } catch {
    console.error("booth_join_failed");
    return { ok: false };
  }
}
