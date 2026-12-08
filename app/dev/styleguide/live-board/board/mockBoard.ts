import data from "@/lib/practice/basketball.json";
import { contrast } from "@/lib/design/tokens";
import { readableColor } from "@/lib/teams";

// Mock data for the live-board layout mockups (Phase 5): the made-up practice
// teams from lib/practice/basketball.json, plus a few extras Jed's own boards
// carry that the app doesn't store yet (team storylines, coaches, a last-game
// line and season highs). Every school, coach and player is invented.

export type BoardPlayer = {
  jersey: string;
  first: string;
  last: string;
  position: string;
  grade: string;
  height: string;
  weight: string;
  respelling: string | null;
  starter: boolean;
  facts: string[];
  /** "19.0 PTS", "4.3 REB", ... the four numbers a board leads with. */
  lead: { label: string; value: string }[];
  /** The next stats an open tile shows (basketball: FG%, 3P%, FT%, MIN). */
  more: { label: string; value: string }[];
  gp: number;
  /** Mock extras, not stored by the app yet. */
  lastGame: string;
  seasonHigh: string;
};

export type GameResult = { date: string; opponent: string; site: string; result: string | null; league: boolean };

export type BoardTeam = {
  key: string;
  school: string;
  mascot: string;
  color: string;
  /** White or ink, whichever reads on the team color. */
  onColor: string;
  /** The team color, darkened if needed to read as text on the page. */
  textColor: string;
  /** A pale tint of the team color, for open-tile backgrounds. Ink reads on it. */
  tint: string;
  record: string;
  league: string;
  streak: string;
  ppg: string;
  oppPpg: string;
  /** "Coach ...", or null when no upload named one. */
  coach: string | null;
  storylines: string[];
  results: GameResult[];
  players: BoardPlayer[];
  /** The team's own numbers for a sport's header strip (football: PPG, YPG, ...). */
  numbers?: { label: string; value: string }[];
  /** Where each player stands on a sport's chart (football units, a volleyball rotation, a batting order, hockey lines). */
  slots?: Slot[];
};

/** One place on a chart: the unit (offense, lineup, forwards...), the group in it (OL, rotation, line 1...), the spot's label, who's there. */
export type Slot = { unit: string; group: string; label: string; jersey: string; starter: boolean };

/** White or ink for text on the color (whichever reads better), the color made readable as text, and its pale tint. */
export function teamColors(color: string): { onColor: string; textColor: string; tint: string } {
  return {
    onColor: contrast("#ffffff", color) >= contrast("#0e1116", color) ? "#ffffff" : "#0e1116",
    textColor: readableColor(color) ?? color,
    tint: mix(color, 0.9),
  };
}

const pct = (made: number, att: number) => (att ? `${Math.round((made / att) * 100)}` : "0");
const per = (n: number, gp: number) => (gp ? (n / gp).toFixed(1) : "0.0");

/** Jersey order the way a board reads it: 00 before 0, then 1, 2, ...; a jersey that isn't a number goes last. */
export function byNumber(a: { jersey: string }, b: { jersey: string }): number {
  const rank = (j: string) => (j === "00" ? -1 : /^\d+$/.test(j) ? Number(j) : Infinity);
  const ra = rank(a.jersey);
  const rb = rank(b.jersey);
  return ra === rb ? a.jersey.localeCompare(b.jersey) : ra < rb ? -1 : 1;
}

const EXTRAS: Record<string, { coach: string; storylines: string[]; opponents: string[] }> = {
  falcons: {
    coach: "Coach Dana Whitfield",
    storylines: ["Pruitt has 15 or more in every game", "Nine straight home wins dating to last season"],
    opponents: ["Harlow Bay", "Pine Hollow", "Briar Point", "Tolland Ridge"],
  },
  comets: {
    coach: "Coach Marcus Oyelaran",
    storylines: ["Hargrove leads the league at 22 a game", "Tuipulotu has four straight double-doubles"],
    opponents: ["Elmwood Park", "Fairhaven", "Tolland Ridge", "Granite Hills"],
  },
};

function mix(hex: string, amount: number): string {
  const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
  return `#${c
    .map((v) =>
      Math.round(v + (255 - v) * amount)
        .toString(16)
        .padStart(2, "0"),
    )
    .join("")}`;
}

function buildTeam(team: (typeof data.teams)[number]): BoardTeam {
  const color = team.roster.primary_color;
  const extras = EXTRAS[team.key];
  const played = team.schedule.filter((g) => g.team_score != null && g.opponent_score != null);
  const wins = played.filter((g) => g.team_score! > g.opponent_score!).length;
  const leagueGames = played.filter((g) => g.is_league);
  const leagueWins = leagueGames.filter((g) => g.team_score! > g.opponent_score!).length;
  let streak = 0;
  const lastWon = played.length ? played[played.length - 1].team_score! > played[played.length - 1].opponent_score! : true;
  for (let i = played.length - 1; i >= 0; i--) {
    if (played[i].team_score! > played[i].opponent_score! !== lastWon) break;
    streak++;
  }
  const sum = (f: (g: (typeof played)[number]) => number) => played.reduce((n, g) => n + f(g), 0);

  const date = (d: string) => {
    const [, m, day] = d.split("-").map(Number);
    return `${m}/${day}`;
  };
  // The results so far, then the games still to play: the board shows as many as fit.
  const upcoming = team.schedule.filter((g) => g.team_score == null);
  const results: GameResult[] = [...played, ...upcoming].map((g) => ({
    date: date(g.game_date),
    opponent: g.opponent,
    site: g.site === "H" ? "vs" : g.site === "A" ? "at" : "vs*",
    result: g.team_score == null ? null : `${g.team_score! > g.opponent_score! ? "W" : "L"} ${g.team_score}-${g.opponent_score}`,
    league: g.is_league,
  }));

  return {
    key: team.key,
    school: team.roster.school,
    mascot: team.roster.mascot,
    color,
    ...teamColors(color),
    record: `${wins}-${played.length - wins}`,
    league: `${leagueWins}-${leagueGames.length - leagueWins}`,
    streak: played.length ? `${lastWon ? "W" : "L"}${streak}` : "\u2013",
    ppg: per(
      sum((g) => g.team_score!),
      played.length,
    ),
    oppPpg: per(
      sum((g) => g.opponent_score!),
      played.length,
    ),
    coach: extras.coach,
    storylines: extras.storylines,
    results,
    players: team.players.map((p, i): BoardPlayer => {
      const s = p.season_stats;
      const high = Math.round((s.pts / Math.max(s.gp, 1)) * 1.45);
      return {
        jersey: p.jersey,
        first: p.first_name,
        last: p.last_name,
        position: p.position,
        grade: p.grade,
        height: p.height,
        weight: p.weight,
        respelling: p.pronunciations[0] ?? null,
        starter: p.starter,
        facts: p.facts,
        lead: [
          { label: "PTS", value: per(s.pts, s.gp) },
          { label: "REB", value: per(s.reb, s.gp) },
          { label: "AST", value: per(s.ast, s.gp) },
          { label: "STL", value: per(s.stl, s.gp) },
        ],
        more: [
          { label: "FG%", value: pct(s.fg_made, s.fg_att) },
          { label: "3P%", value: pct(s.three_made, s.three_att) },
          { label: "FT%", value: pct(s.ft_made, s.ft_att) },
          { label: "MIN", value: per(s.min, s.gp) },
        ],
        gp: s.gp,
        lastGame: `Last game vs ${extras.opponents[3]}: ${Math.max(0, high - 6)} pts, ${Math.round(s.reb / Math.max(s.gp, 1))} reb`,
        seasonHigh: `Season high ${high} pts vs ${extras.opponents[i % 3]}`,
      };
    }),
  };
}

const teams = Object.fromEntries(data.teams.map((t) => [t.key, buildTeam(t)]));

/** In basketball the home team sits on the right (Jed, answer 16 in docs/BUILD_PROGRESS.md). */
export const HOME: BoardTeam = teams[data.matchup.home];
export const AWAY: BoardTeam = teams[data.matchup.away];

export type OpenTile = { team: string; jersey: string; newest: boolean };

/** The two open tiles in the "open" state: Hargrove first, then Przybylski (newest). */
export const OPEN_TILES: OpenTile[] = [
  { team: "comets", jersey: "3", newest: false },
  { team: "falcons", jersey: "5", newest: true },
];

/** Rough width of a name in caps, in ems of Albert Sans at weight 500. */
function capsWidth(name: string): number {
  let em = 0;
  for (const ch of name.toUpperCase()) em += "WM".includes(ch) ? 0.95 : "I'".includes(ch) ? 0.32 : " -".includes(ch) ? 0.35 : 0.68;
  return em * 1.04 + 0.3;
}

/** How large a last name can be in its box (CSS container units), from its letters: big names, never under 18px (16px where Jed allowed it). */
export function nameSize(name: string, max: number, min = 18): string {
  return `clamp(${min}px, calc(100cqw / ${capsWidth(name).toFixed(2)}), ${max}px)`;
}
