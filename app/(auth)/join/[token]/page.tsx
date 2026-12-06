import type { Metadata } from "next";
import { headers } from "next/headers";
import { connection } from "next/server";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { JoinScreen } from "@/components/booth/JoinScreen";
import type { JoinClosed } from "@/components/booth/JoinPanel";
import { matchupOf, whenOf } from "@/lib/booth/invite";
import { visitorFromHeaders } from "@/lib/device";
import { GAME_LINKS } from "@/lib/gameLinks";
import { HOME_PATH, welcomeHref } from "@/lib/nav";
import { getViewer } from "@/lib/server/auth";
import { isLinkToken } from "@/lib/server/booth/link";
import { findInvite } from "@/lib/server/repo/booth";
import { joinGame } from "./actions";

export const metadata: Metadata = { title: "Join a game" };

async function Join({ params }: { params: PageProps<"/join/[token]">["params"] }) {
  await connection();
  const [{ token }, viewer, requestHeaders] = await Promise.all([params, getViewer(), headers()]);
  const user = viewer.user ?? null;
  const here = `/join/${encodeURIComponent(token)}`;
  // A new account gives only their name first (SPEC), then comes back here.
  if (user && user.onboarded === false && visitorFromHeaders(requestHeaders).device === "laptop") redirect(welcomeHref(here, user.welcomeStep));
  const found = isLinkToken(token) ? await findInvite(user?.id ?? null, token) : ({ state: "bad", game: null } as const);
  // The host's own link opens their Invite page.
  if (found.state === "own") redirect(GAME_LINKS.invite({ id: found.game.id }));
  const closed: JoinClosed | null = found.state === "full" || found.state === "ended" || found.state === "removed" || found.state === "bad" ? found.state : null;
  return (
    <JoinScreen
      invite={found.game ? { host: found.game.host, matchup: matchupOf(found.game), when: whenOf(found.game) } : null}
      closed={closed}
      next={here}
      variant={visitorFromHeaders(requestHeaders).device === "phone" ? "phone" : "laptop"}
      home={HOME_PATH}
      signedInAs={user ? user.name?.trim() || user.email : null}
      join={joinGame.bind(null, token)}
    />
  );
}

/**
 * The page a booth partner's link opens (SPEC, Booth Partner Invite; Jed,
 * Dec 6): who invited them to which game, then sign in (or make an account)
 * and Join. A link that no longer works says why. Public, like sign-in.
 */
export default function JoinPage({ params }: PageProps<"/join/[token]">) {
  return (
    <Suspense fallback={null}>
      <Join params={params} />
    </Suspense>
  );
}
