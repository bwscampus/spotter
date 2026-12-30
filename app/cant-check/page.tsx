import type { Metadata } from "next";
import { ReloadButton } from "@/components/shell/ReloadButton";
import { DeadEnd } from "@/components/shell/DeadEnd";

export const metadata: Metadata = { title: { absolute: "StatCast isn't answering" }, robots: { index: false } };

/**
 * What a signed-in page shows while the database can't say who is asking
 * (proxy.ts rewrites to it, keeping the address). Nobody is let in, but nobody
 * is told they're signed out either: signing in couldn't work, and a refresh
 * during a game would look like the board was lost.
 */
export default function CantCheckPage() {
  return (
    <DeadEnd title="StatCast isn't answering" line="Your teams and games are saved. Try again in a few seconds.">
      <ReloadButton>Try again</ReloadButton>
    </DeadEnd>
  );
}
