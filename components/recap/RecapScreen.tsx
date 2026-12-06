"use client";

import { useMemo, useSyncExternalStore } from "react";
import { logRowsForGame } from "@/lib/matching/matchLog";
import { teachOffers } from "@/lib/recap/heard";
import type { TeachPlayer } from "@/lib/recap/teach";
import type { RecapView } from "@/lib/recap/view";
import { Recap, type RecapLinks } from "./Recap";

// The Post-Game Screen with a real game behind it: the page reads the recap
// on the server, and this adds the one thing only this browser knows, the
// spellings the mic wrote for names it held back (the browser's own game log,
// lib/matching/matchLog.ts). They stay here unless the announcer taps Teach.

const noSubscribe = () => () => undefined;

export interface RecapActions {
  saveScore: (gameId: string, first: number | null, second: number | null) => Promise<boolean>;
  teach: (gameId: string, playerId: string, heard: string) => Promise<boolean>;
  pronounce: (teamId: string, playerId: string, pronunciation: string) => Promise<boolean>;
}

export function RecapScreen({
  view,
  teams,
  links,
  actions,
}: {
  view: RecapView;
  /** Both teams' names as the matcher hears them, for the Teach check. */
  teams: { home: TeachPlayer[]; away: TeachPlayer[] };
  links: RecapLinks;
  actions: RecapActions;
}) {
  // The log is in localStorage, so the server and the first paint have none; the offers appear once the browser has read it.
  const inBrowser = useSyncExternalStore(
    noSubscribe,
    () => true,
    () => false,
  );
  const heard = useMemo(() => (inBrowser ? teachOffers(logRowsForGame(view.gameId), view.missed, teams) : {}), [inBrowser, view.gameId, view.missed, teams]);
  // A save that never reaches the server is a save that failed.
  const or = (save: Promise<boolean>) => save.catch(() => false);

  return (
    <Recap
      view={view}
      heard={heard}
      links={links}
      onSaveScore={(first, second) => or(actions.saveScore(view.gameId, first, second))}
      onTeach={(player, spelling) => or(actions.teach(view.gameId, player.id, spelling))}
      onPronounce={(player, pronunciation) => or(actions.pronounce(player.teamId, player.id, pronunciation))}
    />
  );
}
