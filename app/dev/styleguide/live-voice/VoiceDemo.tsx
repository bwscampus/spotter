"use client";

import { useSearchParams } from "next/navigation";
import { useEffect, useRef } from "react";
import { createBoardWriter } from "@/components/live/boardWriter";
import { TopBar, TranscriptBar } from "@/components/live/Frame";
import { builtInBoard } from "@/components/live/layouts";
import { StoryRail } from "@/components/live/prep/StoryRail";
import { byNumber, type LivePlayer } from "@/lib/live/board";
import type { LiveGame } from "@/lib/server/repo/live";
import { FAKE_SPORTS, fakeGame, type FakeSport } from "../fakeGames";

// The live screen with voice, drawn with the mockups' made-up teams: the real
// board, top bar and transcript bar, with tiles opened the way the voice step
// opens them (boardWriter). No mic, no matching, nothing saved.
//   ?sport=basketball|football|volleyball|baseball|ice_hockey  &view=boxes|rows
//   &state=three (two from one team, one from the other; the last is newest)
//         |names (two players who share a last name, both open)
//         |scoring (as three, the newest opened after a scoring word)
//         |quiet (as three, with "Not hearing anything" in the bottom bar)
//         |team (three from the away team)

type State = "three" | "names" | "scoring" | "quiet" | "team";

const starters = (players: LivePlayer[]) => [...players].sort((a, b) => Number(b.starter) - Number(a.starter) || byNumber(a, b));

/** Is the player on the board as it stands (a lineman isn't until he's called)? */
const shown = (id: string) => [...document.querySelectorAll<HTMLElement>(`[data-player="${CSS.escape(id)}"]`)].some((t) => t.checkVisibility());

/** Who opens, oldest first, and whether the newest came after a scoring word. */
function picks(game: LiveGame, state: State): { ids: string[]; scoring: boolean } {
  if (state === "names") {
    const all = [...game.away.players, ...game.home.players];
    const byLast = new Map<string, LivePlayer[]>();
    for (const p of all) byLast.set(p.last, [...(byLast.get(p.last) ?? []), p]);
    const pair = [...byLast.values()].find((list) => list.length > 1) ?? [];
    return { ids: pair.slice(0, 2).map((p) => p.id), scoring: false };
  }
  const away = starters(game.away.players).filter((p) => shown(p.id));
  const home = starters(game.home.players).filter((p) => shown(p.id));
  if (state === "team") return { ids: [away[0], away[2], away[4]].filter(Boolean).map((p) => p.id), scoring: false };
  // Scoring: the away team's player opens last, after the scoring word.
  if (state === "scoring") return { ids: [away[0], home[1], away[2]].filter(Boolean).map((p) => p.id), scoring: true };
  return { ids: [away[0], away[2], home[1]].filter(Boolean).map((p) => p.id), scoring: false };
}

/** Made-up play-by-play for the bottom bar, with the sport's scoring word before the last name when asked. */
const PLAYS: Record<string, (n: string[], score: string) => string> = {
  basketball: (n, score) => `drives the lane ${n[0]} kicks it to ${n[1]}${score} ${n[2]}`,
  football: (n, score) => `${n[0]} with the block, ${n[1]} clears the way${score} ${n[2]}`,
  volleyball: (n, score) => `${n[0]} digs it, ${n[1]} sets${score} ${n[2]}`,
  baseball: (n, score) => `${n[0]} on second, ${n[1]} on first${score} ${n[2]}`,
  ice_hockey: (n, score) => `${n[0]} to ${n[1]} across${score} ${n[2]}`,
};
const SCORING_WORD: Record<string, string> = { basketball: "bucket", football: "touchdown", volleyball: "kill", baseball: "home run", ice_hockey: "goal" };

function said(sport: string, names: string[], scoring: boolean) {
  return (PLAYS[sport] ?? PLAYS.basketball)(names, scoring ? ` ${SCORING_WORD[sport] ?? "scores"}` : "");
}

export function VoiceDemo() {
  const params = useSearchParams();
  const key = FAKE_SPORTS.find((sport) => sport === params.get("sport")) ?? ("basketball" satisfies FakeSport);
  const view = params.get("view") === "rows" ? "rows" : "boxes";
  const state = (["three", "names", "scoring", "quiet", "team"].includes(params.get("state") ?? "") ? params.get("state") : "three") as State;
  const game = fakeGame(key, view);
  const { Board, arrange } = builtInBoard(game.sport);

  const root = useRef<HTMLElement | null>(null);
  const bar = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    if (!root.current) return;
    const writer = createBoardWriter(root.current, { arrange });
    const { ids, scoring } = picks(game, state);
    ids.forEach((id, i) => writer.openPlayer(id, { scoring: scoring && i === ids.length - 1 }));
    // What the voice step writes into the bottom bar: the words heard, or the notice after 75 quiet seconds.
    const heard = bar.current?.querySelector<HTMLElement>("[data-heard]");
    const notice = bar.current?.querySelector<HTMLElement>("[data-not-hearing]");
    const names = ids.map((id) => [...game.away.players, ...game.home.players].find((p) => p.id === id)?.last ?? "");
    if (heard) heard.textContent = (state === "names" ? `on the baseline, it's ${names[0]} with it` : said(key, names, state === "scoring")).toLowerCase();
    if (state === "quiet" && heard && notice) {
      heard.hidden = true;
      notice.hidden = false;
    }
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") writer.closeNewest();
    };
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
      writer.closeAll();
      writer.destroy();
    };
    // The made-up game is the same for one URL.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, state]);

  return (
    <div data-live-board className="relative grid h-dvh w-full grid-cols-[minmax(0,1fr)] grid-rows-[auto_minmax(0,1fr)_auto] overflow-hidden bg-page text-ink">
      <TopBar
        away={game.away}
        home={game.home}
        neutral={game.neutral}
        mic={{ status: "on", graph: null }}
        listening
        fullScreen={false}
        menuOpen={false}
        onMic={() => undefined}
        onFullScreen={() => undefined}
        onMenu={() => undefined}
        onEnd={() => undefined}
        menuButton={null}
      />
      <div className="grid min-h-0 grid-cols-[262px_minmax(0,1fr)] gap-2 p-2">
        <StoryRail away={game.away} home={game.home} rail={game.rail} />
        <main
          ref={(el) => {
            root.current = el;
          }}
          className="min-h-0 min-w-0"
          aria-label="Board"
        >
          <Board key={key} away={game.away} home={game.home} view={view} rail={game.rail} />
        </main>
      </div>
      <div ref={bar}>
        <TranscriptBar error={null} micOn />
      </div>
    </div>
  );
}
