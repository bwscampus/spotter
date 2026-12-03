import type { ReactNode } from "react";
import { Button, buttonClass } from "@/components/ds/Button";
import { cn } from "@/lib/utils";
import { type BoardTeam } from "./mockBoard";

/** The practice game's date, as the schedules write it. */
const TODAY = "12/11";

// What every layout shares: the top bar (Turn on mic, sound level, the
// Listening light, ..., End game), the left column with each team's
// storylines and schedule, and the transcript along the bottom. No glass, no
// blur, no animation: flat surfaces and rules, sized to fill the screen.

export function BoardFrame({ away, home, transcript, children }: { away: BoardTeam; home: BoardTeam; transcript: string; children: ReactNode }) {
  return (
    <div data-live-board className="grid h-dvh w-full grid-rows-[auto_minmax(0,1fr)_auto] overflow-hidden bg-page text-ink">
      <TopBar away={away} home={home} />
      <div className="grid min-h-0 grid-cols-[16.75rem_minmax(0,1fr)] gap-2 p-2 min-[1400px]:grid-cols-[18rem_minmax(0,1fr)]">
        <LeftColumn teams={[away, home]} />
        <main className="min-h-0 min-w-0">{children}</main>
      </div>
      <TranscriptBar text={transcript} />
    </div>
  );
}

function TopBar({ away, home }: { away: BoardTeam; home: BoardTeam }) {
  return (
    <header className="flex h-14 items-center gap-3 border-b border-rule bg-surface px-3">
      <Button className="min-h-10 px-4">Turn off mic</Button>
      <LevelMeter />
      <span className="flex items-center gap-2 text-body font-medium" role="status">
        <span className="size-3.5 rounded-full bg-signal ring-4 ring-signal/25" aria-hidden />
        Listening
      </span>
      <p className="mx-auto truncate text-lead">
        <span style={{ color: away.textColor }} className="font-medium">
          {away.school} {away.mascot}
        </span>{" "}
        at{" "}
        <span style={{ color: home.textColor }} className="font-medium">
          {home.school} {home.mascot}
        </span>
      </p>
      <button
        type="button"
        aria-label="More: audio, refresh info"
        className={buttonClass("quiet", "min-h-10 border border-edge px-4 text-title leading-none text-ink hover:no-underline")}
      >
        …
      </button>
      <button type="button" className={buttonClass("quiet", "min-h-10 border border-edge px-4 text-ink hover:no-underline")}>
        End game
      </button>
    </header>
  );
}

/** A still sound-level meter: ten bars, six lit. */
function LevelMeter() {
  return (
    <span className="flex h-6 items-end gap-0.5" aria-label="Sound level" role="meter" aria-valuenow={60} aria-valuemin={0} aria-valuemax={100}>
      {Array.from({ length: 10 }, (_, i) => (
        <span key={i} className={cn("w-1.5 rounded-sm", i < 6 ? "bg-signal" : "bg-rule")} style={{ height: `${30 + i * 7}%` }} />
      ))}
    </span>
  );
}

function LeftColumn({ teams }: { teams: BoardTeam[] }) {
  return (
    <aside className="flex min-h-0 flex-col gap-2 overflow-hidden">
      {teams.map((team) => (
        <section
          key={team.key}
          className="flex min-h-0 flex-1 flex-col overflow-hidden border border-rule bg-surface"
          aria-label={`${team.mascot} storylines and schedule`}
        >
          <h2 className="flex items-baseline justify-between px-2 py-1 text-lead font-medium" style={{ background: team.color, color: team.onColor }}>
            {team.mascot}
            <span className="text-body">
              {team.record} ({team.league})
            </span>
          </h2>
          <ul className="border-b border-rule px-2 py-1">
            {team.storylines.map((line) => (
              <li key={line} className="py-0.5 text-body leading-snug">
                {line}
              </li>
            ))}
          </ul>
          {/* As many games as fit: a game that doesn't fit wraps into a hidden second column, never half shown. */}
          <ol className="flex min-h-0 flex-1 flex-col flex-wrap content-start overflow-hidden text-body leading-tight">
            {team.results.map((g) => (
              <li key={g.date} className={cn("grid w-full grid-cols-[2.6rem_minmax(0,1fr)_auto] gap-x-1 px-2 py-px", g.date === TODAY && "font-medium")}>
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
      <p className="min-w-0 truncate text-body text-slate [direction:rtl] [text-align:left]">
        <bdi>{text}</bdi>
      </p>
    </footer>
  );
}
