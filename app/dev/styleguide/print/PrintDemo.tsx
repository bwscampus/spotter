"use client";

import { ButtonLink } from "@/components/ds/Button";
import { BottomBar, TopBar } from "@/components/ds/Chrome";
import { ProfileButton } from "@/components/ds/ProfileButton";
import { NavTabs } from "@/components/ds/Tabs";
import { PrintScreen } from "@/components/print/PrintScreen";
import type { LiveTeam } from "@/lib/live/board";
import type { PrintGame, PrintKind } from "@/lib/print/sheets";
import { FAKE_SPORTS, fakeGame } from "../fakeGames";
import { sampleTabs, sampleUser } from "../sample";
import { SHEET } from "../sheet-board/SheetDemo";

// The print screen with made-up games: nothing is read or saved, and Print
// opens the real print window.

const KINDS: readonly PrintKind[] = ["mine", "partner"];
const OWN = "00000000-0000-4000-8000-000000000001";

/** A team padded to `size` players with made-up copies (new numbers), for the longest-roster check. */
function padded(team: LiveTeam, size: number): LiveTeam {
  const players = [...team.players];
  for (let i = 0; players.length < size; i++) {
    const from = team.players[i % team.players.length];
    players.push({ ...from, id: `${from.id}-copy-${i}`, who: `${from.who}-copy-${i}`, jersey: String(100 + i) });
  }
  return { ...team, players };
}

export function PrintDemo({
  sport,
  kind,
  layout,
  pad = 0,
  footerOptional = false,
}: {
  sport: string | null;
  kind: string | null;
  layout: string | null;
  pad?: number;
  /** ?pro=1: the "Leave off the footer line" switch a Pro or free-forever account sees. */
  footerOptional?: boolean;
}) {
  const view = layout === "rows" ? "rows" : "boxes";
  const live = fakeGame(FAKE_SPORTS.find((s) => s === sport) ?? "basketball", view);
  const own = layout === "own";
  const game: PrintGame = {
    sport: live.sport,
    matchup: `${live.away.school} ${live.away.mascot} at ${live.home.school} ${live.home.mascot}`,
    when: "Friday, December 11, 7:00 PM",
    away: pad ? padded(live.away, pad) : live.away,
    home: pad ? padded(live.home, pad) : live.home,
    rail: live.rail,
    stories: live.stories,
    orders: live.orders,
    layout: own ? `mine:${OWN}` : view,
    boards: own ? [{ id: OWN, name: "My old board", template: { ...SHEET, sport: live.sport } }] : [],
  };
  return (
    <div className="bg-booth flex min-h-screen flex-col">
      <TopBar
        tabs={<NavTabs items={sampleTabs} current="Games" label="Main" />}
        actions={
          <>
            <ButtonLink href="/dev/styleguide/create-game">Create game</ButtonLink>
            <ProfileButton initials={sampleUser.initials} />
          </>
        }
      />
      <PrintScreen key={`${game.sport}-${kind}-${layout}-${pad}`} game={game} start={{ kind: KINDS.find((k) => k === kind) }} footerOptional={footerOptional} />
      <BottomBar />
    </div>
  );
}
