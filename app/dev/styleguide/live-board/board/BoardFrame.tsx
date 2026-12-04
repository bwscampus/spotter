import { Maximize } from "lucide-react";
import type { ReactNode } from "react";
import { Button, buttonClass } from "@/components/ds/Button";
import { cn } from "@/lib/utils";
import { type BoardTeam } from "./mockBoard";

// What every layout shares: the top bar (Turn on mic, sound level, the
// listening light, the matchup, Full Screen, "...", End game), the left column
// with each team's coach, storylines and schedule (each shown only when the
// team has it), and the transcript along the bottom. No glass, no blur, no
// animation: flat surfaces and rules, sized to fill the screen.

export type FrameState = {
  /** The mic is on: the sound level moves. Voice isn't built yet, so the light still says "Not listening". */
  mic: boolean;
  /** The "..." menu is open. */
  menu?: boolean;
  /** The "End this game?" check is open. */
  ending?: boolean;
  /** The layout picked for this game, shown checked in the "..." menu. */
  layouts?: { key: string; name: string }[];
  layout?: string;
};

const TRANSCRIPT_OFF = "What the mic hears shows here once voice is on.";

export function BoardFrame({
  away,
  home,
  today,
  frame,
  children,
}: {
  away: BoardTeam;
  home: BoardTeam;
  today: string;
  frame: FrameState;
  children: ReactNode;
}) {
  return (
    <div data-live-board className="relative grid h-dvh w-full grid-cols-[minmax(0,1fr)] grid-rows-[auto_minmax(0,1fr)_auto] overflow-hidden bg-page text-ink">
      <TopBar away={away} home={home} frame={frame} />
      <div className="grid min-h-0 grid-cols-[16.75rem_minmax(0,1fr)] gap-2 p-2 min-[1400px]:grid-cols-[18rem_minmax(0,1fr)]">
        <LeftColumn teams={[away, home]} today={today} />
        <main className="min-h-0 min-w-0">{children}</main>
      </div>
      <TranscriptBar text={TRANSCRIPT_OFF} />
      {frame.menu ? <MoreMenu frame={frame} /> : null}
      {frame.ending ? <EndCheck /> : null}
    </div>
  );
}

const bordered = "min-h-10 border border-edge px-4 text-ink hover:no-underline";

function TopBar({ away, home, frame }: { away: BoardTeam; home: BoardTeam; frame: FrameState }) {
  return (
    <header className="flex h-14 items-center gap-3 border-b border-rule bg-surface px-3">
      {frame.mic ? (
        <Button variant="quiet" className={bordered}>
          Turn off mic
        </Button>
      ) : (
        <Button className="min-h-10 px-4">Turn on mic</Button>
      )}
      <LevelMeter on={frame.mic} />
      <span className="flex items-center gap-2 text-body font-medium whitespace-nowrap" role="status">
        <span className="size-3.5 rounded-full border-2 border-edge bg-surface" aria-hidden />
        Not listening
      </span>
      <p className="mx-auto min-w-0 truncate text-lead">
        <span style={{ color: away.textColor }} className="font-medium">
          {away.school} {away.mascot}
        </span>{" "}
        at{" "}
        <span style={{ color: home.textColor }} className="font-medium">
          {home.school} {home.mascot}
        </span>
      </p>
      <button type="button" className={buttonClass("quiet", cn(bordered, "gap-2 whitespace-nowrap"))}>
        <Maximize className="size-5" aria-hidden />
        Full screen
      </button>
      <button
        type="button"
        aria-label="More: audio, refresh info, board layout"
        aria-expanded={frame.menu ?? false}
        className={buttonClass("quiet", cn(bordered, "text-title leading-none", frame.menu && "bg-page"))}
      >
        …
      </button>
      <button type="button" className={buttonClass("quiet", cn(bordered, "whitespace-nowrap"))}>
        End game
      </button>
    </header>
  );
}

/** Ten bars. With the mic off they sit empty; on, they show the room's sound (still here: a picture of one moment). */
function LevelMeter({ on }: { on: boolean }) {
  const lit = on ? 6 : 0;
  return (
    <span className="flex h-6 items-end gap-0.5" aria-label="Sound level" role="meter" aria-valuenow={lit * 10} aria-valuemin={0} aria-valuemax={100}>
      {Array.from({ length: 10 }, (_, i) => (
        <span key={i} className={cn("w-1.5 rounded-sm", i < lit ? "bg-signal" : "bg-rule")} style={{ height: `${30 + i * 7}%` }} />
      ))}
    </span>
  );
}

function LeftColumn({ teams, today }: { teams: BoardTeam[]; today: string }) {
  return (
    <aside className="flex min-h-0 flex-col gap-2 overflow-hidden">
      {teams.map((team) => (
        <section
          key={team.key}
          className="flex min-h-0 flex-1 flex-col overflow-hidden border border-rule bg-surface"
          aria-label={`${team.mascot}: ${team.storylines.length ? "storylines and " : ""}schedule`}
        >
          <h2 className="flex items-baseline justify-between px-2 py-1 text-lead font-medium" style={{ background: team.color, color: team.onColor }}>
            {team.mascot}
            <span className="text-body">
              {team.record} ({team.league})
            </span>
          </h2>
          {team.coach ? <p className="truncate border-b border-rule px-2 text-body text-slate">{team.coach}</p> : null}
          {/* Shown only when the team has storylines (Jed, Dec 3: "the name of the game is dynamic"). */}
          {team.storylines.length ? (
            <ul className="border-b border-rule px-2 py-1">
              {team.storylines.map((line) => (
                <li key={line} className="py-0.5 text-body leading-snug">
                  {line}
                </li>
              ))}
            </ul>
          ) : null}
          {/* As many games as fit: a game that doesn't fit wraps into a hidden second column, never half shown. */}
          <ol className="flex min-h-0 flex-1 flex-col flex-wrap content-start overflow-hidden text-body leading-tight">
            {team.results.map((g) => (
              <li key={g.date} className={cn("grid w-full grid-cols-[2.6rem_minmax(0,1fr)_auto] gap-x-1 px-2 py-px", g.date === today && "font-medium")}>
                <span className="text-slate tabular-nums">{g.date}</span>
                <span className="truncate">
                  {g.site === "at" ? "@ " : ""}
                  {g.opponent}
                </span>
                <span className="text-right tabular-nums">{g.result ?? ""}</span>
              </li>
            ))}
          </ol>
        </section>
      ))}
    </aside>
  );
}

function TranscriptBar({ text }: { text: string }) {
  return (
    <footer className="flex h-11 items-center gap-3 border-t border-rule bg-surface px-3" aria-label="What the mic hears">
      <p className="min-w-0 truncate text-body text-slate">{text}</p>
    </footer>
  );
}

/** The "..." menu: audio (which mic), refresh info, and the board layout for this game. A plain panel, no glass. */
function MoreMenu({ frame }: { frame: FrameState }) {
  const item = "flex min-h-11 w-full items-center gap-3 px-4 text-left text-body hover:bg-page";
  return (
    <div role="menu" aria-label="More" className="absolute top-14 right-[8.5rem] z-10 w-[22rem] border border-edge bg-surface py-2">
      <p className="px-4 pb-1 text-body text-slate">Audio</p>
      <button type="button" role="menuitemradio" aria-checked className={item}>
        <span className="w-5 font-medium">✓</span>MacBook Pro Microphone
      </button>
      <button type="button" role="menuitemradio" aria-checked={false} className={item}>
        <span className="w-5" />
        USB Headset
      </button>
      <div className="my-2 border-t border-rule" />
      <button type="button" role="menuitem" className={item}>
        <span className="w-5" />
        Refresh info
      </button>
      {frame.layouts?.length ? (
        <>
          <div className="my-2 border-t border-rule" />
          <p className="px-4 pb-1 text-body text-slate">Board for this game</p>
          {frame.layouts.map((l) => (
            <button key={l.key} type="button" role="menuitemradio" aria-checked={l.key === frame.layout} className={item}>
              <span className="w-5 font-medium">{l.key === frame.layout ? "✓" : ""}</span>
              {l.name}
            </button>
          ))}
        </>
      ) : null}
    </div>
  );
}

/** End game asks once. A plain dialog: no glass, no blur, no animation. */
function EndCheck() {
  return (
    <div className="absolute inset-0 z-20 grid place-items-center bg-ink/40">
      <div role="dialog" aria-modal aria-labelledby="end-title" className="w-[30rem] border border-edge bg-surface p-6">
        <h2 id="end-title" className="text-heading font-light">
          End this game?
        </h2>
        <p className="mt-2 text-body text-slate">The mic turns off and the board closes. You&apos;ll see the post-game page next.</p>
        <div className="mt-6 flex justify-end gap-3">
          <Button variant="quiet" className={bordered}>
            Keep calling
          </Button>
          <Button className="min-h-10 px-5">End game</Button>
        </div>
      </div>
    </div>
  );
}
