"use client";

import { useEffect, useMemo, useSyncExternalStore } from "react";
import { recordMicAnswer } from "@/lib/analytics/track";
import { logRowsForGame } from "@/lib/matching/matchLog";
import { csvFileName, heardCsv } from "@/lib/recap/csv";
import { teachOffers } from "@/lib/recap/heard";
import type { TeachPlayer } from "@/lib/recap/teach";
import type { RecapView } from "@/lib/recap/view";
import { Recap, type RecapDownloads, type RecapLinks } from "./Recap";

// The Post-Game Screen with a real game behind it: the page reads the recap
// on the server, and this adds the one thing only this browser knows, the
// spellings the mic wrote for names it held back (the browser's own game log,
// lib/matching/matchLog.ts). They stay here unless the announcer taps Teach.

const noSubscribe = () => () => undefined;

/** Saves text as a file from the browser: nothing is sent anywhere. */
function saveFile(text: string, name: string) {
  const url = URL.createObjectURL(new Blob([text], { type: "text/csv;charset=utf-8" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export interface RecapActions {
  saveScore: (gameId: string, first: number | null, second: number | null) => Promise<boolean>;
  teach: (gameId: string, playerId: string, heard: string) => Promise<boolean>;
  pronounce: (teamId: string, playerId: string, pronunciation: string) => Promise<boolean>;
  feedback: (question: "hard", answer: string, gameId: string) => Promise<boolean>;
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
  const rows = useMemo(() => (inBrowser ? logRowsForGame(view.gameId) : []), [inBrowser, view.gameId]);
  const heard = useMemo(() => teachOffers(rows, view.missed, teams), [rows, view.missed, teams]);
  // The game log (Jed, Dec 6: CSV): the players from the server; what the mic heard only from this laptop's own log.
  const downloads: RecapDownloads | null = view.saved
    ? {
        players: `/api/games/${encodeURIComponent(view.gameId)}/log.csv`,
        heard: rows.length > 0 ? () => saveFile(heardCsv(rows), csvFileName(view.gameDate, "heard")) : null,
      }
    : null;
  // The mic's answer for this game, read now that the live board is closed (mic_prompt_result).
  useEffect(() => recordMicAnswer(view.gameId), [view.gameId]);
  // A save that never reaches the server is a save that failed.
  const or = (save: Promise<boolean>) => save.catch(() => false);

  return (
    <Recap
      view={view}
      heard={heard}
      links={links}
      downloads={downloads}
      onSaveScore={(first, second) => or(actions.saveScore(view.gameId, first, second))}
      onTeach={(player, spelling) => or(actions.teach(view.gameId, player.id, spelling))}
      onPronounce={(player, pronunciation) => or(actions.pronounce(player.teamId, player.id, pronunciation))}
      onHard={(answer) => or(actions.feedback("hard", answer, view.gameId))}
    />
  );
}
