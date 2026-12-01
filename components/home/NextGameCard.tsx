"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button, buttonClass } from "@/components/ds/Button";
import { draftHref } from "@/components/games/UpcomingGames";
import { teamFill } from "@/lib/board/teamColor";
import { gameDay, nextDraft, type Draft } from "@/lib/game/drafts";
import { confirmEndingOpenGame, startDraftGame } from "@/lib/game/startGame";
import { boardLabel, prepRows, startable, untilText } from "@/lib/home/home";
import { sportLabel, type TeamSummary } from "@/lib/rosters/types";
import { templateForSport, type BoardChoices } from "@/lib/setup/choices";
import { useToday } from "@/lib/ui/useToday";
import { PrepTag } from "./parts";

/** One team's name on its own colour, with whichever ink reads on it. */
function TeamSlab({ name, color, side }: { name: string; color: string | null | undefined; side: "H" | "A" }) {
  return (
    <span className="px-2.5 py-1" style={teamFill({ side, name, color: color ?? null })}>
      {name.toUpperCase()}
    </span>
  );
}

/**
 * The top of a returning account's Home (design: A-Home): the soonest game
 * still to come, what is left to do for it, and Start. Start makes the game
 * in this browser and opens the mic check (Jed, Nov 30: "Start before game
 * day opens mic check"). Dates are the browser's to say, in its own time zone.
 */
export function NextGameCard({
  drafts,
  teams,
  canListen,
  choices,
}: {
  drafts: Draft[];
  teams: TeamSummary[];
  /** An email account that hasn't confirmed its address can't listen yet, so it gets Open, not Start. */
  canListen: boolean;
  choices: Pick<BoardChoices, "footballTemplate" | "basketballTemplate">;
}) {
  const router = useRouter();
  const today = useToday();
  const [starting, setStarting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (today === null) return <div className="h-[168px] border-2 border-sb-ink bg-white" aria-hidden="true" />;
  const next = nextDraft(drafts, today);

  if (!next) {
    return (
      <section aria-labelledby="home-next" className="flex flex-wrap items-center justify-between gap-4 border-2 border-sb-ink bg-white px-[22px] py-[18px] shadow-sb-hard">
        <div>
          <div className="font-sb-mono text-[13px] font-semibold text-sb-stamp">NEXT GAME</div>
          <h1 id="home-next" className="mt-2 mb-0 font-sb-cond text-[32px] leading-none font-bold">
            Nothing on the calendar.
          </h1>
          <p className="mt-2 mb-0 text-[15px] text-sb-ink-2">
            {drafts.length > 0
              ? "A game you set up has passed its date without being started. It's under Upcoming games, or set up a new one."
              : "Set up your next game: pick both teams and your board is ready."}
          </p>
        </div>
        <Link href="/games/new" className={buttonClass("primary", "min-h-[52px] px-[22px] text-[17px]")}>
          New game
        </Link>
      </section>
    );
  }

  const until = untilText(next.gameDate, today);
  const rows = prepRows(next, teams, today);
  const color = (id: string | null) => (id ? teams.find((team) => team.id === id)?.color : null);
  const canGo = startable(next, teams, today) && canListen;

  async function start() {
    if (!next || !confirmEndingOpenGame()) return;
    setStarting(true);
    setError(null);
    const started = await startDraftGame(next, "home", today!);
    if (!started.ok) {
      setStarting(false);
      setError(started.error);
      return;
    }
    router.push(`/games/${encodeURIComponent(started.gameId)}/mic-check`);
  }

  return (
    <section aria-labelledby="home-next" className="grid grid-cols-1 border-2 border-sb-ink bg-white shadow-sb-hard min-[1100px]:grid-cols-[1.3fr_1fr_auto]">
      <div className="border-b border-sb-ink px-[22px] py-[18px] min-[1100px]:border-r min-[1100px]:border-b-0">
        <div className="font-sb-mono text-[13px] font-semibold text-sb-stamp">
          NEXT GAME · {gameDay(next.gameDate).toUpperCase()}
          {until ? ` · ${until.toUpperCase()}` : ""}
        </div>
        <h1 id="home-next" className="mt-2 mb-0 flex flex-wrap items-center gap-3 font-sb-cond text-[38px] leading-none font-bold">
          <TeamSlab name={next.awaySchool ?? "Away team?"} color={color(next.awayId)} side="A" />
          <span className="text-[22px]">at</span>
          <TeamSlab name={next.homeSchool ?? "Home team?"} color={color(next.homeId)} side="H" />
        </h1>
        <div className="mt-2.5 text-[15px] text-sb-ink-2">
          {[sportLabel(next.sport), next.booth ? `Hosted by ${next.booth.hostLabel}` : `Board ${boardLabel(next.sport, templateForSport(choices, next.sport))}`]
            .filter(Boolean)
            .join(" · ")}
        </div>
      </div>
      <ul className="m-0 flex list-none flex-col justify-center gap-0.5 border-b border-sb-ink px-[18px] py-3 text-[15px] min-[1100px]:border-b-0">
        {rows.map((row) => (
          <li key={row.label} className="flex min-h-11 items-center justify-between gap-2.5">
            <span>{row.label}</span>
            <PrepTag tone={row.tone} text={row.value} href={row.href} />
          </li>
        ))}
      </ul>
      <div className="flex flex-col justify-center gap-2.5 px-[22px] py-[18px] min-[1100px]:border-l min-[1100px]:border-sb-ink">
        {canGo ? (
          <Button variant="primary" disabled={starting} onClick={() => void start()} className="min-h-[52px] text-[17px]">
            {starting ? "Starting…" : next.booth?.hostLive || next.partnerStarted ? "Join the game" : "Start game"}
          </Button>
        ) : null}
        <Link href={draftHref(next)} className={buttonClass(canGo ? "outline" : "primary", canGo ? "" : "min-h-[52px] text-[17px]")}>
          {startable(next, teams, today) ? "Open game" : next.booth ? "Open" : "Finish setup"}
        </Link>
        {error && (
          <p role="alert" className="m-0 max-w-[260px] text-sm font-semibold text-sb-stamp">
            {error}
          </p>
        )}
        {!canListen && startable(next, teams, today) && <p className="m-0 max-w-[260px] text-sm text-sb-ink-2">Confirm your email to start a game.</p>}
      </div>
    </section>
  );
}
