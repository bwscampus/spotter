import type { LayoutKey } from "@/lib/live/layouts";
import { isScoringStat } from "@/lib/live/scoringWords";
import type { GameResult, LivePlayer, LiveStat, LiveTeam } from "@/lib/live/board";
import type { LiveGame } from "@/lib/server/repo/live";
import type { BoardTeam } from "../live-board/board/mockBoard";
import { SPORTS, type SportKey } from "../live-board/board/sports";

// The made-up teams of the board mockups (every school, coach and player
// invented) as the real live board's data, so the voice mockups draw the real
// boards with fake data: nothing loaded, nothing saved.

/** The mockups' sport keys as the app's sport codes. */
export const SPORT_CODES: Record<SportKey, string> = {
  basketball: "basketball",
  football: "football",
  volleyball: "volleyball",
  baseball: "baseball",
  hockey: "ice_hockey",
};

const site = (s: string): GameResult["site"] => (s === "at" || s === "@" ? "at" : s === "vs*" ? "vs*" : "vs");

function liveTeam(team: BoardTeam, side: "home" | "away", sport: string, today: string): LiveTeam {
  const mark = (s: LiveStat): LiveStat => (isScoringStat(sport, s.label) ? { ...s, scoring: true } : s);
  const players: LivePlayer[] = team.players.map((p) => ({
    id: `${team.key}-${p.jersey}`,
    jersey: p.jersey,
    first: p.first,
    last: p.last,
    position: p.position,
    grade: p.grade,
    height: p.height,
    weight: p.weight,
    respelling: p.respelling,
    starter: p.starter,
    facts: p.facts,
    lead: p.lead.map(mark),
    more: p.more.map(mark),
  }));
  return {
    side,
    id: team.key,
    school: team.school,
    mascot: team.mascot,
    color: team.color,
    onColor: team.onColor,
    textColor: team.textColor,
    tint: team.tint,
    record: team.record || null,
    streak: team.streak || null,
    numbers: team.numbers ?? [],
    coach: team.coach ? team.coach.replace(/^Coach\s+/, "") : null,
    storylines: team.storylines,
    results: team.results.map((g) => ({ ...g, site: site(g.site), today: g.date === today })),
    players,
  };
}

/** A sport's made-up game as the live screen gets it, on board `layout`. */
export function fakeGame(key: SportKey, layout: LayoutKey): LiveGame {
  const mock = SPORTS[key];
  const sport = SPORT_CODES[key];
  const away = liveTeam(mock.away, "away", sport, mock.today);
  const home = liveTeam(mock.home, "home", sport, mock.today);
  // The mock teams' own storylines, as pinned ones about the team.
  const pinned = (team: LiveTeam) => team.storylines.map((headline, i) => ({ key: `${team.side}:${i}`, headline, playerId: null }));
  return {
    id: `demo-${key}`,
    sport,
    neutral: false,
    date: "2026-12-11",
    away,
    home,
    layout,
    template: null,
    // The mockup opens tiles itself; it never listens.
    voice: { home: [], away: [], picks: [] },
    stories: { home: pinned(home), away: pinned(away) },
  };
}
