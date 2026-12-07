"use client";

import { ButtonLink } from "@/components/ds/Button";
import { BottomBar, TopBar } from "@/components/ds/Chrome";
import { ProfileButton } from "@/components/ds/ProfileButton";
import { NavTabs } from "@/components/ds/Tabs";
import { PrintScreen } from "@/components/print/PrintScreen";
import type { LiveTeam } from "@/lib/live/board";
import { PRACTICE_BOARD, PRACTICE_STORIES } from "@/lib/practice/liveTeams";
import type { PaperSize, PrintGame, PrintKind } from "@/lib/print/sheets";
import type { LiveStory } from "@/lib/storylines/types";
import { FOOTBALL } from "../live-board/board/mockSports";
import type { BoardTeam } from "../live-board/board/mockBoard";
import { sampleTabs, sampleUser } from "../sample";

// The print screen with made-up games: nothing is read or saved, and Print
// opens the real print window. Basketball is the practice game (Kettle Creek
// at Ashford Glen); football is the live-board mockups' Larkspur at Cedar Falls.

const BASKETBALL: PrintGame = {
  sport: "basketball",
  matchup: "Kettle Creek Comets at Ashford Glen Falcons",
  when: "Friday, December 11, 7:00 PM",
  away: PRACTICE_BOARD.away,
  home: PRACTICE_BOARD.home,
  stories: PRACTICE_STORIES,
  layout: "a",
  template: null,
};

/** A mockup team as the real board's LiveTeam. */
function live(side: "home" | "away", team: BoardTeam): LiveTeam {
  return {
    side,
    id: team.key,
    school: team.school,
    mascot: team.mascot,
    color: team.color,
    onColor: team.onColor,
    textColor: team.textColor,
    tint: team.tint,
    record: team.record,
    streak: team.streak,
    numbers: team.numbers ?? [],
    coach: team.coach,
    storylines: team.storylines,
    results: [],
    players: team.players.map((p) => ({ ...p, id: `${team.key}-${p.jersey}` })),
  };
}

/** Each storyline about the one player whose surname it names, else the team's. */
function stories(team: LiveTeam): LiveStory[] {
  return team.storylines.map((headline, i) => {
    const named = team.players.filter((player) => new RegExp(`\\b${player.last}\\b`).test(headline));
    return { key: `${team.side}:${i}`, headline, playerId: named.length === 1 ? named[0].id : null };
  });
}

const footballAway = live("away", FOOTBALL.away);
const footballHome = live("home", FOOTBALL.home);
const FOOTBALL_GAME: PrintGame = {
  sport: "football",
  matchup: "Larkspur Otters at Cedar Falls Foxes",
  when: "Friday, December 4, 7:00 PM",
  away: footballAway,
  home: footballHome,
  stories: { away: stories(footballAway), home: stories(footballHome) },
  layout: "a",
  template: null,
};

const KINDS: readonly PrintKind[] = ["mine", "classic", "partner"];

/** A team padded to `size` players with made-up copies (new numbers), for the longest-roster check. */
function padded(team: LiveTeam, size: number): LiveTeam {
  const players = [...team.players];
  for (let i = 0; players.length < size; i++) {
    const from = team.players[i % team.players.length];
    players.push({ ...from, id: `${from.id}-copy-${i}`, jersey: String(100 + i) });
  }
  return { ...team, players };
}

export function PrintDemo({
  sport,
  kind,
  size,
  layout,
  pad = 0,
  footerOptional = false,
}: {
  sport: string | null;
  kind: string | null;
  size: string | null;
  layout: string | null;
  pad?: number;
  /** ?pro=1: the "Leave off the footer line" switch a Pro or free-forever account sees. */
  footerOptional?: boolean;
}) {
  const chosen = sport === "football" ? FOOTBALL_GAME : BASKETBALL;
  const sample = pad > 0 ? { ...chosen, away: padded(chosen.away, pad), home: padded(chosen.home, pad) } : chosen;
  // ?layout=a|b|c picks the announcer's board; none means they never picked one.
  const game: PrintGame = { ...sample, layout: layout === "none" ? null : layout === "b" || layout === "c" ? layout : "a" };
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
      <PrintScreen
        key={`${game.sport}-${kind}-${size}-${game.layout}-${pad}`}
        game={game}
        start={{ kind: KINDS.find((k) => k === kind), size: size === "letter" ? "letter" : ("tabloid" satisfies PaperSize) }}
        footerOptional={footerOptional}
      />
      <BottomBar />
    </div>
  );
}
