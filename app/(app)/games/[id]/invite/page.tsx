import type { Metadata } from "next";
import { headers } from "next/headers";
import { connection } from "next/server";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { InvitePanel } from "@/components/booth/InvitePanel";
import { emailFor, joinedLine, matchupOf, whenOf } from "@/lib/booth/invite";
import { getViewer } from "@/lib/server/auth";
import { joinUrl, siteOrigin } from "@/lib/server/booth/link";
import { getInvite, SEATS } from "@/lib/server/repo/booth";
import { linkCopied, makeNewLink, removeFromGame, sendInvite } from "./actions";

export const metadata: Metadata = { title: "Invite a partner" };

async function Invite({ params }: { params: PageProps<"/games/[id]/invite">["params"] }) {
  await connection();
  const [{ id }, viewer, requestHeaders] = await Promise.all([params, getViewer(), headers()]);
  // Another account's game, or one that's gone: not found.
  const invite = viewer.user ? await getInvite(viewer.user.id, id) : null;
  if (!invite) notFound();
  const link = invite.token ? joinUrl(siteOrigin(requestHeaders), invite.token) : "";
  const email = emailFor(invite.game, link, Boolean(process.env.EMAIL_REPLY_TO?.trim()));
  return (
    <InvitePanel
      view={{
        matchup: matchupOf(invite.game),
        when: whenOf(invite.game),
        link,
        partners: invite.partners.map((p) => ({ id: p.id, name: p.name, joined: joinedLine(p.joinedAt, invite.game) })),
        seats: SEATS,
        ended: invite.game.status === "ended",
      }}
      actions={{
        email: { subject: email.subject, html: email.html },
        send: sendInvite.bind(null, id),
        remove: removeFromGame.bind(null, id),
        copied: linkCopied.bind(null, id),
        newLink: makeNewLink.bind(null, id),
      }}
    />
  );
}

/**
 * The Invite page (SPEC, Booth Partner Invite; Jed, Dec 6): the game's one
 * link, to copy or to email from StatCast after seeing the exact email; who
 * joined, with Remove; and Make a new link. Up to 2 partners, until the game ends.
 */
export default function InvitePage({ params }: PageProps<"/games/[id]/invite">) {
  return (
    <Suspense fallback={null}>
      <Invite params={params} />
    </Suspense>
  );
}
