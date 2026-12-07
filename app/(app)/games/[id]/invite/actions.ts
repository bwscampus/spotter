"use server";

import { headers } from "next/headers";
import { emailFor } from "@/lib/booth/invite";
import { publish } from "@/lib/server/booth/bus";
import { joinUrl, siteOrigin } from "@/lib/server/booth/link";
import { readSession } from "@/lib/server/auth";
import { sendPartnerInvite } from "@/lib/server/email";
import { recordLater } from "@/lib/server/events";
import { countInviteEmail, getInvite, markShared, newLink, removePartner } from "@/lib/server/repo/booth";

// =============================================================================
// The Invite page's actions (SPEC, Booth Partner Invite; Jed, Dec 6), each for
// the signed-in account's own game only: email the link, remove a partner,
// make a new link. Bound to the game's id by the page.
// =============================================================================

const looksLikeEmail = (value: string) => value.length <= 320 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
const replies = () => Boolean(process.env.EMAIL_REPLY_TO?.trim());

/** "Email it": the email the page showed, to the address typed. The address is used once and kept nowhere. */
export async function sendInvite(gameId: string, address: string): Promise<{ ok: boolean; tooMany?: boolean }> {
  try {
    const requestHeaders = await headers();
    const user = await readSession(requestHeaders);
    const to = String(address ?? "").trim();
    if (!user?.approved || !looksLikeEmail(to)) return { ok: false };
    const counted = await countInviteEmail(user.id, String(gameId));
    if (counted === "limit") return { ok: false, tooMany: true };
    if (counted !== "sent") return { ok: false };
    const invite = await getInvite(user.id, String(gameId));
    if (!invite?.token) return { ok: false };
    const url = joinUrl(siteOrigin(requestHeaders), invite.token);
    const sent = await sendPartnerInvite(to, emailFor(invite.game, url, replies()), url);
    if (sent) {
      await markShared(user.id, invite.game.id);
      recordLater(user.id, "partner_invited", { how: "email" }, invite.game.id);
    }
    return { ok: sent };
  } catch {
    console.error("booth_invite_not_sent");
    return { ok: false };
  }
}

/** Copy link worked: Home's "Invite a booth partner" is done. Nothing comes back. */
export async function linkCopied(gameId: string): Promise<void> {
  try {
    const user = await readSession(await headers());
    if (!user?.approved) return;
    await markShared(user.id, String(gameId));
    recordLater(user.id, "partner_invited", { how: "copy" }, String(gameId));
  } catch {
    console.error("booth_link_copied_not_saved");
  }
}

/** Remove: the partner's board stops getting the host's tiles, and they hear it at once. */
export async function removeFromGame(gameId: string, partnerId: string): Promise<boolean> {
  try {
    const user = await readSession(await headers());
    if (!user?.approved) return false;
    const id = String(gameId);
    const name = await removePartner(user.id, id, String(partnerId));
    if (!name) return false;
    const invite = await getInvite(user.id, id);
    publish(id, { type: "removed", by: invite?.game.host ?? "The announcer" }, { to: String(partnerId) });
    publish(id, { type: "left", name }, { except: String(partnerId) });
    return true;
  } catch {
    console.error("booth_remove_failed");
    return false;
  }
}

/** Make a new link: the old one stops working. The new link and the email that now carries it. */
export async function makeNewLink(gameId: string): Promise<{ link: string; email: { subject: string; html: string } } | null> {
  try {
    const requestHeaders = await headers();
    const user = await readSession(requestHeaders);
    if (!user?.approved) return null;
    const token = await newLink(user.id, String(gameId));
    const invite = token ? await getInvite(user.id, String(gameId)) : null;
    if (!token || !invite) return null;
    const link = joinUrl(siteOrigin(requestHeaders), token);
    const email = emailFor(invite.game, link, replies());
    return { link, email: { subject: email.subject, html: email.html } };
  } catch {
    console.error("booth_new_link_failed");
    return null;
  }
}
