import { liveTeam, type PlayerSource, type ScheduleSource } from "@/lib/live/board";
import { NO_ORDERS } from "@/lib/live/prep/order";
import type { SavedBoard } from "@/lib/live/template";
import type { LiveGame } from "@/lib/server/repo/live";
import { onAir, onRail } from "@/lib/storylines/setup";
import type { Storyline } from "@/lib/storylines/types";
import data from "./designTeams.json";

// =============================================================================
// The made-up teams of the approved "Upload your own board" designs (Jed,
// Dec 26, 2026): Harbor State and Ridgeline in five sports, in the form an
// upload saves, put through the same liveTeam() a real game is. The site and
// the designs then show the same players and numbers, so only the layout can
// differ. Every school, player and number is invented.
// =============================================================================

export type DesignSport = keyof typeof data;
export const DESIGN_SPORTS = Object.keys(data) as DesignSport[];

type Side = "away" | "home";
/** `who` is "12|Cole|Merritt|how to say it|QB|Sr.|6-3|212|Fresno, Calif."; `games` are stat lines, newest first. */
type Row = { id: string; who: string; bats?: string; throws?: string; starter?: boolean; facts: string[]; extra?: unknown; season: string[]; games: string[] };
type Told = [side: Side, playerId: string | null, headline: string, support: string];

const TEAM = {
  away: { school: "Harbor State", mascot: "Herons", color: "#17407a" },
  home: { school: "Ridgeline", mascot: "Bears", color: "#9e2430" },
} as const;
/** The game's day, the days between games, and a usual score. */
const PLAN: Record<DesignSport, { today: string; every: number; score: [number, number] }> = {
  football: { today: "2026-11-13", every: 7, score: [31, 20] },
  basketball: { today: "2027-01-08", every: 3, score: [80, 70] },
  baseball: { today: "2027-05-07", every: 2, score: [6, 3] },
  ice_hockey: { today: "2027-01-09", every: 4, score: [4, 2] },
  volleyball: { today: "2026-11-03", every: 3, score: [3, 1] },
};
const EARLIER = ["Weston", "Danby", "Corliss", "Aldine", "Fenwick", "Tilden", "Barlow", "Marlow", "Oakes"];

const day = (today: string, days: number) => new Date(Date.parse(`${today}T00:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10);
const counts = (record: string) => record.split("-").map(Number);

/** "@Corliss W 41-10 *": away at Corliss, a league win. */
function played(text: string): Omit<ScheduleSource, "game_date"> {
  const [, at, opponent, , ours, theirs, league] = text.match(/^(@?)(.+) ([WLT]) (\d+)-(\d+)( \*)?$/)!;
  return { opponent, site: at ? "A" : "H", team_score: Number(ours), opponent_score: Number(theirs), is_league: Boolean(league) };
}

/** The season: the games the designs name, after enough earlier ones to make the team's record and league record. */
function season(sport: DesignSport, side: Side): ScheduleSource[] {
  const { games, record, league, ...rest } = data[sport];
  const { today, every, score } = PLAN[sport];
  const named = games[side].map(played);
  const result = (g: Omit<ScheduleSource, "game_date">) => Math.sign(g.team_score! - g.opponent_score!);
  // Wins, losses and ties still to come, in all games and in league ones. The losses came first.
  const left = (want: string, list: typeof named) => [1, -1, 0].map((r, i) => (counts(want)[i] ?? 0) - list.filter((g) => result(g) === r).length);
  const inLeague = left(
    league[side],
    named.filter((g) => g.is_league),
  );
  const earlier = left(record[side], named).flatMap((n, r) =>
    Array.from({ length: n }, (_, i): Omit<ScheduleSource, "game_date"> => {
      const [high, low] = score;
      const [ours, theirs] = r === 0 ? [high, low] : r === 1 ? [low, high] : [low, low];
      return { opponent: EARLIER[(i * 2 + r) % EARLIER.length], site: i % 2 ? "A" : "H", team_score: ours, opponent_score: theirs, is_league: i < inLeague[r] };
    }),
  );
  // Losses here and there among the wins, not all at the start: a 31-14 team isn't on a 31-game streak.
  const spread = earlier
    .map((game) => ({ game, r: result(game) }))
    .map(({ game, r }, _, list) => {
      const same = list.filter((x) => x.r === r);
      return { game, at: (same.findIndex((x) => x.game === game) + 0.5) / same.length };
    })
    .sort((x, y) => x.at - y.at)
    .map(({ game }) => game);
  const all = [...spread, ...named];
  const next = "next" in rest ? (rest.next as Record<Side, string>)[side] : null;
  return [
    ...all.map((g, i) => ({ ...g, game_date: day(today, (i - all.length) * every) })),
    ...(next
      ? [
          {
            game_date: day(today, 1),
            opponent: next.replace("@", ""),
            site: next.startsWith("@") ? ("A" as const) : ("H" as const),
            team_score: null,
            opponent_score: null,
            is_league: false,
          },
          // A name bar has the next two (Jed, Dec 30).
          {
            game_date: day(today, 1 + every),
            opponent: EARLIER.find((name) => name !== next.replace("@", ""))!,
            site: next.startsWith("@") ? ("H" as const) : ("A" as const),
            team_score: null,
            opponent_score: null,
            is_league: false,
          },
        ]
      : []),
  ];
}

function players(sport: DesignSport, side: Side, schedule: readonly ScheduleSource[]): PlayerSource[] {
  const past = schedule.filter((g) => g.team_score !== null).reverse();
  return (data[sport][side] as Row[]).map((row) => {
    const [jersey, first_name, last_name, say, position, grade, height, weight, hometown] = row.who.split("|");
    return {
      id: row.id,
      jersey,
      first_name,
      last_name,
      position,
      grade,
      height,
      weight,
      pronunciations: say ? [say] : [],
      starter: Boolean(row.starter),
      facts: row.facts,
      season_lines: row.season,
      hometown,
      bats: row.bats,
      throws: row.throws,
      extra: row.extra,
      who: `${last_name.toLowerCase()}|${jersey}`,
      game_lines: row.games.map((line, i) => ({ date: past[i].game_date, opponent: past[i].opponent, line })),
    };
  });
}

/** A sport's design game as the live screen gets it, drawn with this board of the announcer's own. */
export function designGame(sport: DesignSport, board: SavedBoard | null): LiveGame {
  const team = (side: Side) => {
    const schedule = season(sport, side);
    return liveTeam(
      side,
      { id: `design-${side}`, ...TEAM[side], coach: data[sport].coach[side], storylines: [], cards: data[sport].cards[side] },
      players(sport, side, schedule),
      schedule,
      sport,
      PLAN[sport].today,
    );
  };
  const pinned = (data[sport].stories as Told[]).map(
    ([side, playerId, headline, support], i) => ({ key: `design:${i}`, side, playerId, headline, support }) as Storyline,
  );
  return {
    id: `design-${sport}`,
    sport,
    neutral: false,
    date: PLAN[sport].today,
    away: team("away"),
    home: team("home"),
    layout: board ? `mine:${board.id}` : "boxes",
    builtIn: "boxes",
    boards: board ? [board] : [],
    voice: { home: [], away: [], picks: [] },
    rail: onRail(pinned),
    stories: { home: onAir(pinned, "home"), away: onAir(pinned, "away") },
    orders: NO_ORDERS,
  };
}
