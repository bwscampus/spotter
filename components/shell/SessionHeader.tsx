import { Suspense } from "react";
import { initialsFor } from "@/lib/auth/initials";
import { getViewer } from "@/lib/server/auth";
import { accountSettings } from "@/lib/server/repo/account";
import { AppHeader } from "./AppHeader";

async function HeaderForViewer({ signedOut }: { signedOut: "none" | "plain" }) {
  const viewer = await getViewer();
  const user = "user" in viewer ? viewer.user : undefined;
  if (!user) return signedOut === "plain" ? <AppHeader account={null} /> : null;
  const settings = await accountSettings(user.id).catch(() => null);
  return <AppHeader account={{ initials: initialsFor(user.name, user.email), email: user.email, mode: settings?.mode ?? "light" }} />;
}

/**
 * The header with the signed-in person's account. The session is request data,
 * so under Cache Components it's read inside Suspense and streams in with the
 * page. `signedOut`: what to show with no session. "none" on public pages (Jed,
 * Dec 1: no header when signed out); "plain" on signed-in pages, which proxy.ts
 * already gated, so it only shows if the session ended mid-request.
 */
export function SessionHeader({ signedOut }: { signedOut: "none" | "plain" }) {
  return (
    <Suspense fallback={signedOut === "plain" ? <AppHeader account={null} /> : null}>
      <HeaderForViewer signedOut={signedOut} />
    </Suspense>
  );
}
