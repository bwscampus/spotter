"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef } from "react";
import { ButtonLink } from "@/components/ds/Button";
import { BottomBar, TopBar as PageBar } from "@/components/ds/Chrome";
import { MotionRoot } from "@/components/ds/MotionRoot";
import { ProfileButton } from "@/components/ds/ProfileButton";
import { NavTabs } from "@/components/ds/Tabs";
import { CreateGame, type TeamPlayer } from "@/components/game/CreateGame";
import type { StoryAbout } from "@/components/game/StorylinesSetup";
import { createBoardWriter } from "@/components/live/boardWriter";
import { LeftColumn, TopBar, TranscriptBar } from "@/components/live/Frame";
import { BOARDS } from "@/components/live/layouts";
import { lightStories } from "@/components/live/stories";
import type { GameTeam } from "@/lib/createGame";
import { layoutId } from "@/lib/live/layouts";
import { arrange, onAir } from "@/lib/storylines/setup";
import type { StorylineSetup } from "@/lib/storylines/types";
import { fakeGame } from "../live-voice/fakeGame";
import { sampleTabs, sampleUser } from "../sample";
import { FAKE_NOTE, FAKE_STORIES } from "./fakeStories";

// Storylines with made-up teams (Kettle Creek Comets at Ashford Glen Falcons):
// nothing is read or saved, every name is invented.
//   ?view=setup (Create Game's Storylines section)
//     &state=list (as it comes: the top 5 pinned) | edit (one open to edit)
//           | add (the "Add your own" form) | added (a note added, one hidden)
//           | full (8 pinned: Pin waits) | empty (nothing uploaded to work from)
//   ?view=live (the live screen's left column)
//     &state=rest | lit (Pruitt's and Hargrove's tiles open, their storylines lit)
//           | cut (8 pinned; Tuipulotu's storyline didn't fit, and his tile is open)

const team = (id: string, school: string, mascot: string, color: string): GameTeam => ({ id, school, mascot, sport: "basketball", season: "2026-27", color });
const FALCONS = team("falcons", "Ashford Glen", "Falcons", "#7a1f2b");
const COMETS = team("comets", "Kettle Creek", "Comets", "#1d4e89");

const p = (id: string, jersey: string, first: string, last: string, callRate: number, statLine: string): TeamPlayer => ({
  id,
  jersey,
  first,
  last,
  callRate,
  statLine,
});
const PLAYERS: Record<string, TeamPlayer[]> = {
  falcons: [p("falcons-0", "0", "Jaylen", "Pruitt", 20, "PPG 19.0, APG 4.8"), p("falcons-11", "11", "Isaiah", "Carter", 6, "PPG 8.3, RPG 4.8")],
  comets: [p("comets-3", "3", "Tyson", "Hargrove", 22, "PPG 22.0"), p("comets-23", "23", "Darius", "Carter", 7, "PPG 10.3, RPG 5.3")],
};

const ABOUTS: StoryAbout[] = [
  { value: "falcons", label: "Falcons", side: "home", playerId: null, who: null },
  { value: "comets", label: "Comets", side: "away", playerId: null, who: null },
  { value: "both", label: "Both teams", side: "both", playerId: null, who: null },
  ...[
    ...PLAYERS.falcons.map((pl) => ({ pl, side: "home" as const, team: "Falcons" })),
    ...PLAYERS.comets.map((pl) => ({ pl, side: "away" as const, team: "Comets" })),
  ].map(({ pl, side, team: name }) => ({ value: pl.id, label: `${pl.first} ${pl.last}, ${name}`, side, playerId: pl.id, who: pl.id })),
];

const keys = (...k: string[]) => k;
const ALL = FAKE_STORIES.map((r) => r.key);
/** Eight pinned, the Comets' list longer than their half of the column, Tuipulotu's last. */
const CUT = keys(
  "milestone:falcons-0:pts:1000",
  "uploaded:home:0",
  "leader:comets-3:pts",
  "meeting:2027-01-22",
  "high:away",
  "form:home",
  "leader:comets-1:ast",
  "high:comets-13:pts",
);
const SETUPS: Record<string, StorylineSetup | null> = {
  added: {
    order: [...ALL.slice(0, 5), FAKE_NOTE.key, ...ALL.slice(5)],
    pinned: [...ALL.slice(0, 5), FAKE_NOTE.key],
    hidden: keys("leader:comets-1:ast"),
    edits: {},
    added: [FAKE_NOTE],
  },
  full: { order: ALL, pinned: ALL.slice(0, 8), hidden: [], edits: {}, added: [] },
  cut: {
    order: CUT,
    pinned: CUT,
    hidden: [],
    edits: {},
    added: [],
  },
};

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

function Setup({ state }: { state: string }) {
  const router = useRouter();
  const rows = state === "empty" ? [] : FAKE_STORIES;
  return (
    <div className="bg-booth flex min-h-screen flex-col">
      <PageBar
        tabs={<NavTabs items={sampleTabs} current="" label="Main" />}
        actions={
          <>
            <ButtonLink href="/dev/styleguide/create-game">Create game</ButtonLink>
            <ProfileButton initials={sampleUser.initials} />
          </>
        }
      />
      <main className="mx-auto w-full max-w-[1120px] flex-1 px-gutter pt-block pb-block">
        <MotionRoot>
          <CreateGame
            key={state}
            teams={[FALCONS, COMETS]}
            initial={{
              home: FALCONS,
              away: COMETS,
              storylines: { setup: SETUPS[state] ?? null, editing: state === "edit" ? "leader:comets-3:pts" : undefined, adding: state === "add" },
            }}
            actions={{
              playersFor: async (id) => PLAYERS[id] ?? [],
              uploadHref: () => "/dev/styleguide/teams?state=create",
              schedule: async () => {
                await wait(600);
                router.push("/dev/styleguide/games");
                return { ok: true };
              },
              start: () => router.push("/dev/styleguide/storylines?view=live"),
              storylinesFor: async () => ({ rows, abouts: ABOUTS }),
            }}
          />
        </MotionRoot>
      </main>
      <BottomBar />
    </div>
  );
}

function Live({ state }: { state: string }) {
  const game = fakeGame("basketball", "a");
  const { Board, arrange: arrangeBoard } = BOARDS[layoutId(game.sport, "a")];
  const { pinned } = arrange(FAKE_STORIES, state === "cut" ? SETUPS.cut : null);
  const stories = { home: onAir(pinned, "home"), away: onAir(pinned, "away") };
  const root = useRef<HTMLElement | null>(null);
  useEffect(() => {
    if (!root.current) return;
    const writer = createBoardWriter(root.current, { arrange: arrangeBoard });
    const ids = state === "lit" ? ["comets-3", "falcons-0"] : state === "cut" ? ["comets-13"] : [];
    for (const id of ids) writer.openPlayer(id);
    // What the voice step does after it opens tiles: their players' storylines light.
    lightStories(document, writer.openPlayers());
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
        menuButton={null}
      />
      <div className="grid min-h-0 grid-cols-[16.75rem_minmax(0,1fr)] gap-2 p-2 min-[1400px]:grid-cols-[18rem_minmax(0,1fr)]">
        <LeftColumn teams={[game.away, game.home]} stories={stories} />
        <main
          ref={(el) => {
            root.current = el;
          }}
          className="min-h-0 min-w-0"
          aria-label="Board"
        >
          <Board away={game.away} home={game.home} />
        </main>
      </div>
      <TranscriptBar error={null} micOn />
    </div>
  );
}

export function StorylinesDemo() {
  const params = useSearchParams();
  const view = params.get("view") === "live" ? "live" : "setup";
  const state = params.get("state") ?? (view === "live" ? "rest" : "list");
  return view === "live" ? <Live key={state} state={state} /> : <Setup state={state} />;
}
