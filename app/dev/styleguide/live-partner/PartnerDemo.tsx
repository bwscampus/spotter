"use client";

import { useEffect, useRef } from "react";
import { BoothNotice } from "@/components/live/BoothNotice";
import { createBoardWriter } from "@/components/live/boardWriter";
import { LeftColumn, TopBar, TranscriptBar } from "@/components/live/Frame";
import { BOARDS } from "@/components/live/layouts";
import { byNumber, type LivePlayer } from "@/lib/live/board";
import { layoutId } from "@/lib/live/layouts";
import { fakeGame } from "../live-voice/fakeGame";

// The live board with a booth partner, drawn with made-up teams: nothing is
// heard, sent or saved.
//   ?state=joined   the host's board: Sam Ortiz joined, one of the three open
//                   tiles came from Sam (the partner mark)
//          |left    the host's board after Sam left
//          |partner Sam's board: Leave game in place of End game, and the
//                   tile Dana's mic opened carries her mark
//          |ended   Sam's board when Dana ends the game
//          |removed Sam's board when Dana removes Sam

const STATES = ["joined", "left", "partner", "ended", "removed"] as const;
type State = (typeof STATES)[number];

const starters = (players: LivePlayer[]) => [...players].sort((a, b) => Number(b.starter) - Number(a.starter) || byNumber(a, b));

export function PartnerDemo({ state: asked }: { state: string | null }) {
  const picked = asked as State | null;
  const state = picked && STATES.includes(picked) ? picked : "joined";
  const guest = state === "partner" || state === "ended" || state === "removed";
  const other = guest ? "Dana" : "Sam";
  const game = fakeGame("basketball", "a");
  const { Board, arrange } = BOARDS[layoutId(game.sport, "a")];

  const root = useRef<HTMLElement | null>(null);
  useEffect(() => {
    if (!root.current) return;
    const writer = createBoardWriter(root.current, { arrange });
    const away = starters(game.away.players);
    const home = starters(game.home.players);
    // Oldest first; the middle one came from the other mic. (The real board writer marks it; here the demo writes the same attributes.)
    const ids = [away[0].id, home[1].id, away[2].id];
    ids.forEach((id) => writer.openPlayer(id));
    const tile = root.current.querySelector<HTMLElement>(`[data-player="${CSS.escape(ids[1])}"][data-open]`);
    tile?.setAttribute("data-from", "partner");
    const tag = tile?.querySelector<HTMLElement>("[data-partner-tag]");
    if (tag) tag.textContent = `Opened by ${other}`;
    return () => {
      writer.closeAll();
      writer.destroy();
    };
    // The made-up game is the same for one URL.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state]);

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
        endLabel={guest ? "Leave game" : "End game"}
        menuButton={null}
      />
      <div className="grid min-h-0 grid-cols-[16.75rem_minmax(0,1fr)] gap-2 p-2 min-[1400px]:grid-cols-[18rem_minmax(0,1fr)]">
        <LeftColumn teams={[game.away, game.home]} />
        <main
          ref={(el) => {
            root.current = el;
          }}
          className="min-h-0 min-w-0"
          aria-label="Board"
        >
          <Board key={state} away={game.away} home={game.home} />
        </main>
      </div>
      <TranscriptBar
        error={null}
        micOn
        partner={
          state === "joined"
            ? { line: "Sam Ortiz joined: both mics on", on: true }
            : state === "left"
              ? { line: "Sam Ortiz left", on: false }
              : state === "partner"
                ? { line: "With Dana Reyes: both mics on", on: true }
                : null
        }
      />
      {state === "ended" ? <BoothNotice kind="ended" host="Dana Reyes" onClose={() => undefined} onContinue={() => undefined} /> : null}
      {state === "removed" ? <BoothNotice kind="removed" host="Dana Reyes" onClose={() => undefined} /> : null}
    </div>
  );
}
