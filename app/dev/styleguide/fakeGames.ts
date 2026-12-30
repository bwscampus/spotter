import type { CardKind, TeamCard } from "@/lib/yourBoard/contents";
import { liveTeam, type LiveTeam, type PlayerSource, type ScheduleSource } from "@/lib/live/board";
import type { LayoutKey } from "@/lib/live/layouts";
import { NO_ORDERS } from "@/lib/live/prep/order";
import { onAir, onRail } from "@/lib/storylines/setup";
import { PINNED_PER_TEAM, storiesOn, type Storyline } from "@/lib/storylines/types";
import type { LiveGame } from "@/lib/server/repo/live";

// =============================================================================
// A made-up game for each sport with a prep board, for the styleguide and the
// tests: rosters of the usual size, with stat lines and game-by-game lines in
// the form an upload saves, put through the same liveTeam() a real game is.
// Every school, player and number is invented (never a real roster). The
// numbers come from a fixed formula, so a screenshot is the same every time.
// =============================================================================

export type FakeSport = "basketball" | "baseball" | "football" | "volleyball" | "ice_hockey";
export const FAKE_SPORTS: readonly FakeSport[] = ["basketball", "baseball", "football", "volleyball", "ice_hockey"];

function random(seed: string) {
  let h = 2166136261;
  for (const c of seed) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return (low: number, high: number) => {
    h = Math.imul(h ^ (h >>> 15), 2246822507) + 0x6d2b79f5;
    return low + ((((h ^ (h >>> 13)) >>> 0) % 10007) / 10007) * (high - low);
  };
}
type Rand = ReturnType<typeof random>;
type Cells = Record<string, number>;
const whole = (n: number) => Math.max(0, Math.round(n));
const avg = (n: number) => n.toFixed(3).replace(/^0/, "");
const text = (cells: Record<string, number | string>) =>
  Object.entries(cells)
    .map(([label, value]) => `${label} ${value}`)
    .join(", ");

type Kind = "hoops" | "bat" | "pitch" | "pass" | "rush" | "rec" | "def" | "kick" | "punt" | "volley" | "skate" | "goal";

/** One game's numbers. `best` runs from 1 (the team's best) to 0. */
const GAME: Record<Kind, (r: Rand, best: number) => Cells> = {
  hoops: (r, best) => {
    const [three, two, ft] = [whole(best * r(0, 3)), whole(best * r(2, 8)), whole(best * r(0, 5))];
    return {
      PTS: three * 3 + two * 2 + ft,
      REB: whole(1 + best * r(1, 8)),
      AST: whole(best * r(0, 6)),
      STL: whole(r(0, 2.4)),
      BLK: whole(r(0, 1.6)),
      FGM: three + two,
      FGA: three + two + whole(r(1, 7)),
      "3PM": three,
      "3PA": three + whole(r(0, 4)),
      FTM: ft,
      FTA: ft + whole(r(0, 2)),
    };
  },
  bat: (r, best) => {
    const h = whole(r(0, 1.4 + best * 1.3));
    const hr = h && r(0, 1) < best * 0.3 ? 1 : 0;
    return { AB: 4, R: whole(r(0, 1.4)), H: h, HR: hr, RBI: hr + whole(r(0, 0.6 + best)), SB: whole(r(0, 0.8)) };
  },
  pitch: (r, best) => ({ IP: whole(3 + best * 3), H: whole(r(2, 5)), ER: whole(r(0, 3)), BB: whole(r(0, 3)), K: whole(2 + best * r(3, 7)) }),
  pass: (r) => {
    const att = whole(r(19, 29));
    return { CMP: whole(att * r(0.56, 0.72)), ATT: att, YDS: whole(r(170, 285)), TD: whole(r(0.6, 3.4)), INT: whole(r(0, 1.3)) };
  },
  rush: (r, best) => {
    const n = whole(3 + best * r(8, 15));
    return { CAR: n, YDS: whole(n * r(4.4, 7.8)), TD: whole(best * r(0, 2)), LONG: whole(r(9, 48)) };
  },
  rec: (r, best) => {
    const n = whole(1 + best * r(1, 5));
    return { REC: n, YDS: whole(n * r(10, 17)), TD: whole(best * r(0, 1.4)), LONG: whole(r(14, 52)) };
  },
  def: (r, best) => ({
    TKL: whole(2 + best * r(2, 7)),
    TFL: whole(best * r(0, 2)),
    SACKS: whole(best * r(0, 1.4)),
    INT: whole(r(0, 0.7)),
    PBU: whole(r(0, 1.3)),
    FF: whole(r(0, 0.6)),
  }),
  kick: (r) => {
    const [fg, pat] = [whole(r(0, 2)), whole(r(2, 5))];
    return { FGM: fg, FGA: fg + whole(r(0, 0.7)), LNG: fg ? whole(r(24, 47)) : 0, XPM: pat, XPA: pat, PTS: fg * 3 + pat };
  },
  punt: (r) => ({ PUNTS: whole(r(2, 5)), LNG: whole(r(41, 58)), IN20: whole(r(0, 2)) }),
  volley: (r, best) => ({
    K: whole(best * r(5, 17)),
    D: whole(r(2, 14)),
    TB: whole(r(0, 4)),
    SA: whole(r(0, 2.4)),
    AST: whole(r(0, 3)),
    R: whole(r(5, 20)),
  }),
  skate: (r, best) => {
    const [g, a] = [whole(best * r(0, 1.7)), whole(best * r(0, 1.9))];
    return { G: g, A: a, PTS: g + a, "+/-": whole(r(0, 2)), SOG: g + whole(r(0, 4)), PIM: r(0, 1) < 0.2 ? 2 : 0 };
  },
  goal: (r) => {
    const sa = whole(r(20, 33));
    const ga = whole(r(0, 3.4));
    return { SA: sa, GA: ga, SV: sa - ga, W: r(0, 1) < 0.75 ? 1 : 0, SO: ga ? 0 : 1 };
  },
};
const TABLE: Partial<Record<Kind, string>> = {
  bat: "Batting",
  pitch: "Pitching",
  pass: "Passing",
  rush: "Rushing",
  rec: "Receiving",
  def: "Defense",
  kick: "Kicking",
  punt: "Punting",
  goal: "Goalie",
};
const BEST = new Set(["LONG", "LNG"]);

/** The season lines an upload would save for these games. */
function season(kind: Kind, games: Cells[]): string[] {
  const n = games.length;
  const total: Cells = {};
  for (const game of games)
    for (const [label, value] of Object.entries(game)) total[label] = BEST.has(label) ? Math.max(total[label] ?? 0, value) : (total[label] ?? 0) + value;
  const per = (label: string) => (total[label] / n).toFixed(1);
  const table = TABLE[kind] ? `${TABLE[kind]}: ` : "";
  switch (kind) {
    case "hoops":
      return [text({ PPG: per("PTS"), RPG: per("REB"), APG: per("AST"), SPG: per("STL"), BPG: per("BLK") }), text({ GP: n, ...total })];
    case "bat":
      return [table + text({ AVG: avg(total.H / total.AB), ...total, OBP: avg(total.H / total.AB + 0.07) })];
    case "pitch":
      return [
        table +
          text({
            ERA: ((total.ER * 7) / total.IP).toFixed(2),
            "W-L": `${Math.ceil(n * 0.7)}-${Math.floor(n * 0.3)}`,
            IP: `${total.IP}.0`,
            H: total.H,
            BB: total.BB,
            K: total.K,
            WHIP: ((total.H + total.BB) / total.IP).toFixed(2),
          }),
      ];
    case "punt":
      return [table + text({ PUNTS: total.PUNTS, AVG: "39.4", LNG: total.LNG, IN20: total.IN20 })];
    case "volley":
      return [text({ MP: n, ...total, "HIT%": ".264" })];
    case "skate":
      return [text({ GP: n, ...total, "+/-": `+${total["+/-"]}` })];
    case "goal":
      return [table + text({ GP: n, W: total.W, GAA: (total.GA / n).toFixed(2), "SV%": avg(total.SV / total.SA), SO: total.SO, SV: total.SV, SA: total.SA })];
    default:
      return [table + text(total)];
  }
}

type Plan = { today: string; every: number; games: number; opponents: string[]; high: number };
const PLANS: Record<FakeSport, Plan> = {
  basketball: { today: "2027-01-22", every: 3, games: 17, high: 78, opponents: ["Hilltop", "Mesa", "Bonita", "Granite", "Valley", "Monte Vista"] },
  baseball: { today: "2027-04-24", every: 3, games: 20, high: 9, opponents: ["Alta", "Cedar", "Loma", "Pine Hill", "Bay View"] },
  football: { today: "2026-11-20", every: 7, games: 10, high: 42, opponents: ["Bonita", "Granite", "Hilltop", "Mesa", "Cedar"] },
  volleyball: { today: "2026-10-28", every: 3, games: 20, high: 3, opponents: ["Cedar", "Loma", "Bay View", "Alta", "Pine Hill"] },
  ice_hockey: { today: "2027-01-16", every: 4, games: 18, high: 6, opponents: ["Duluth Bay", "Cedar", "Rainy Lake", "Pine Hill", "Loon Lake"] },
};
/** Straight wins, for the teams whose storyline says so. */
const STREAK: Record<string, number> = { w: 7, m: 8, l: 6, h: 5 };
const dayBefore = (today: string, days: number) => new Date(Date.parse(`${today}T00:00:00Z`) - days * 86_400_000).toISOString().slice(0, 10);

type Notes = Record<string, string[]>;
/** Players as "3|Marcus|Bell|G|Sr." with how to say the name as a sixth part; a "*" before the number is a starter. */
type Group = { kinds: Kind[]; top?: number; low?: number; players: string[] };

function build(
  sport: FakeSport,
  side: "home" | "away",
  key: string,
  school: string,
  mascot: string,
  color: string,
  rival: string,
  groups: Group[],
  notes: Notes = {},
): LiveTeam {
  const plan = PLANS[sport];
  const dates = Array.from({ length: plan.games }, (_, i) => dayBefore(plan.today, plan.every * (plan.games - i)));
  const luck = random(`${key} schedule`);
  // One earlier meeting: the same score on both schedules.
  const met = plan.games - 9;
  const schedule: ScheduleSource[] = dates.map((date, i) => {
    const won = i === met ? side === "home" : i >= plan.games - (STREAK[key] ?? 0) || (i !== plan.games - 1 - (STREAK[key] ?? 0) && luck(0, 1) < 0.78);
    const top = i === met ? plan.high : whole(plan.high * luck(0.7, 1));
    const low = i === met ? whole(plan.high * 0.8) - 1 : Math.min(top - 1, whole(top * luck(0.4, 0.9)));
    return {
      game_date: date,
      opponent: i === met ? rival : plan.opponents[i % plan.opponents.length],
      site: i % 2 ? "A" : "H",
      team_score: won ? top : low,
      opponent_score: won ? low : top,
      is_league: i % 3 === 0,
    };
  });
  const players = groups.flatMap(({ kinds, top = 1, low = 0.15, players: roster }) =>
    roster.map((entry, i): PlayerSource => {
      const [no, first, last, position, grade, say] = entry.replace("*", "").split("|");
      const best = top - (top - low) * (roster.length > 1 ? i / (roster.length - 1) : 0);
      const played = kinds.map((kind) => {
        const r = random(`${key}${no}${kind}`);
        const mine = kind === "pitch" ? dates.filter((_, d) => d % 4 === i % 4) : dates;
        return { kind, games: mine.map((date) => ({ date, cells: GAME[kind](r, best) })) };
      });
      return {
        id: `${key}-${no}`,
        jersey: no,
        first_name: first,
        last_name: last,
        position,
        grade,
        height: "",
        weight: "",
        pronunciations: say ? [say] : [],
        starter: entry.startsWith("*"),
        facts: notes[no] ?? [],
        season_lines: played.flatMap(({ kind, games }) =>
          season(
            kind,
            games.map((g) => g.cells),
          ),
        ),
        who: `${last.toLowerCase()}|${no}`,
        game_lines: played.flatMap(({ kind, games }) =>
          games.map(({ date, cells }) => ({
            date,
            opponent: schedule[dates.indexOf(date)].opponent,
            line: (TABLE[kind] ? `${TABLE[kind]}: ` : "") + text(cells),
          })),
        ),
      };
    }),
  );
  // Today's game, and four to come.
  const later = [0, 1, 2, 3, 4].map((n): ScheduleSource => ({
    game_date: dayBefore(plan.today, -n * plan.every),
    opponent: n === 0 ? rival : plan.opponents[(n + 2) % plan.opponents.length],
    site: (n === 0 ? side === "home" : n % 2 === 0) ? "H" : "A",
    team_score: null,
    opponent_score: null,
    is_league: n < 3,
  }));
  return liveTeam(side, { id: key, school, mascot, color, ...COACH[key], cards: FILED[sport]?.[side] }, players, [...schedule, ...later], sport, plan.today);
}

/** As typed on the team's page, some with a line about them. */
const COACH: Record<string, { coach: string; storylines: string[] }> = {
  w: { coach: "Dana Whitlow, 9th year, 171-98", storylines: ["Whitlow is 2 wins from a 20-win season"] },
  c: { coach: "Marcus Tillery, 4th year, 61-42", storylines: ["Tillery played point guard here, class of 2004"] },
  r: { coach: "Joe Farrow, 12th year, 204-131", storylines: [] },
  m: { coach: "Ana Whitcomb, 5th year, 88-41", storylines: [] },
  l: { coach: "Dan Prewitt, 6th year, 44-21", storylines: ["Prewitt has two league titles, 2022 and 2024"] },
  v: { coach: "Luis Aldana, 3rd year, 21-13", storylines: [] },
  h: { coach: "Mel Kaneshiro, 7th year", storylines: [] },
  f: { coach: "Jo Barrett, 11th year, 212-96", storylines: ["Barrett has coached 14 all-league players"] },
  n: { coach: "Kris Vanek, 8th year, 101-66-9", storylines: [] },
  i: { coach: "Bill Sorley", storylines: ["Sorley won the state title in 2019"] },
};

/** The team info some of the made-up teams' files had: the board fills in what baseball and volleyball don't say. */
const box = (kind: CardKind, title: string, rest: Partial<TeamCard>): TeamCard => ({ kind, title, side: null, lines: [], table: null, ...rest });
const byQuarter = (title: string, cols: string[], school: string, own: string[], them: string[]) =>
  box("quarters", title, {
    table: {
      cols: ["", ...cols],
      rows: [
        [school, ...own],
        ["Opponents", ...them],
      ],
    },
  });
const numbers = (rows: [string, string][]) => box("stats", "Team stats", { table: { cols: [], rows } });
const FILED: Partial<Record<FakeSport, Record<"away" | "home", TeamCard[]>>> = {
  football: {
    away: [
      numbers([
        ["Total yards", "412.3"],
        ["Rushing", "188.6"],
        ["Passing", "223.7"],
        ["Third down", "46%"],
        ["Turnovers", "9"],
        ["Penalties a game", "5.4"],
      ]),
      byQuarter("Score by quarter", ["1", "2", "3", "4", "OT"], "Lincoln", ["82", "104", "67", "71", "3"], ["31", "48", "39", "42", "0"]),
      box("notes", "Team notes", { lines: ["Won the coin toss 8 times, deferred all 8", "Scored first in 7 of 9"] }),
    ],
    home: [
      numbers([
        ["Total yards", "368.9"],
        ["Rushing", "201.2"],
        ["Passing", "167.7"],
        ["Third down", "41%"],
        ["Turnovers", "12"],
        ["Time of possession", "26:14"],
      ]),
      byQuarter("Score by quarter", ["1", "2", "3", "4", "OT"], "Valley", ["64", "88", "59", "77", "0"], ["38", "41", "52", "45", "0"]),
    ],
  },
  basketball: {
    away: [byQuarter("Score by quarter", ["1st", "2nd", "3rd", "4th"], "Westview", ["221", "248", "239", "262"], ["190", "204", "211", "233"])],
    home: [
      byQuarter("Score by quarter", ["1st", "2nd", "3rd", "4th"], "Central", ["230", "218", "244", "219"], ["187", "215", "199", "208"]),
      box("notes", "Team notes", { lines: ["9-1 when leading at the half"] }),
    ],
  },
  ice_hockey: {
    away: [byQuarter("Goals by period", ["1st", "2nd", "3rd", "OT"], "North Shore", ["14", "21", "18", "2"], ["9", "12", "15", "1"])],
    home: [byQuarter("Goals by period", ["1st", "2nd", "3rd", "OT"], "Iron Range", ["17", "15", "19", "1"], ["10", "14", "11", "2"])],
  },
};

type Said = [side: "home" | "away" | "both", playerId: string | null, headline: string, support: string];
const SAID: Record<FakeSport, Said[]> = {
  basketball: [
    ["away", null, "Westview has won 7 straight", "Last loss was Dec 5 at Hilltop, 61-58"],
    ["home", null, "Central is unbeaten at home, 8-0", "Holding visitors to 49.1 points a game"],
    ["away", "w-3", "Bell needs 41 for 5th in school scoring", "Averaging 21.0 over the last 5"],
    ["away", "w-11", "Okafor has 8 straight double-doubles", "Longest streak in the league this season"],
    ["home", "c-2", "Price has 30 or more in 3 home games", "Averages 24.6 at home, 17.8 on the road"],
    ["home", "c-13", "Nwosu is one rebound short of 500", "Would be the third Cougar to get there"],
    ["away", "w-5", "Reyes leads the team with 42 threes", "Made 6 against Hilltop on Dec 5"],
    ["both", null, "Both are 5-1 in league", "The winner sits alone in first"],
  ],
  baseball: [
    ["home", null, "Mesa Verde has won 8 straight", "Outscored opponents 61-14 in the streak"],
    ["away", null, "Rancho Vista is 9-3 in league", "A win pulls them within a game of first"],
    ["home", "m-24", "Kowalczyk is 2 homers from the record", "The school mark is 10, set in 2014"],
    ["away", "r-27", "Jackson took Castellanos deep in 2025", "The only homer Castellanos allowed all year"],
    ["home", "m-18", "Castellanos struck out 11 on Apr 3", "Allowed Rancho Vista 2 hits in 6 innings"],
    ["home", "m-2", "Alvarez has an 11-game hit streak", "Longest in the league this season"],
    ["away", "r-5", "Morales has hit in 9 straight", "Batting .412 in that stretch"],
    ["away", "r-17", "De La Cruz has 3 shutouts", "The team record for a season is 4"],
  ],
  football: [
    ["away", null, "Lincoln has won 6 straight", "Only loss was by 3 at Bonita in Week 4"],
    ["home", null, "Valley is unbeaten at home", "5-0, allowing 11.2 points a game"],
    ["both", null, "Both are 5-0 in league", "The winner takes the title"],
    ["away", "l-9", "Lund needs 214 yards for 3,000", "The school record is 3,102, set in 2017"],
    ["away", "l-15", "Ostrowski has 5 straight 100-yard games", "Two short of the school record"],
    ["home", "v-69", "Delgado has passed 1,000 yards twice", "First Viking to do it in back-to-back years"],
    ["home", "v-4", "Holloway has 4 picks in 5 games", "Returned one for a score last week"],
    ["away", "l-94", "Ellison leads the league in sacks", "Had 3 against Bonita in Week 4"],
  ],
  volleyball: [
    ["away", null, "Harbor Point has won 5 straight", "Dropped only 4 sets in that run"],
    ["both", null, "The first meeting went five sets", "Harbor Point won 15-13 on Sep 30"],
    ["away", "h-12", "Lindholm needs 9 kills for 1,000", "Would be the fourth Heron to reach it"],
    ["home", "f-9", "Marquez had 24 kills on Sep 30", "Her season high, against Harbor Point"],
    ["home", "f-14", "Vanderberg leads the league in blocks", "1.4 a set, 41 on the season"],
    ["home", "f-3", "Imai has 20 digs in 4 straight", "Tied for the longest run in school history"],
    ["away", "h-7", "Osei has 6 aces in her last 3 matches", "Had 5 all of September"],
    ["home", null, "Summit is 9-1 at home", "The loss was in five to Cedar"],
  ],
  ice_hockey: [
    ["away", null, "North Shore is 7-0-1 in its last 8", "Allowing 1.4 goals a game in that stretch"],
    ["home", null, "Iron Range is unbeaten at home", "8-0-1 at the Iron Arena"],
    ["both", null, "This is a rematch of the Dec 12 game", "Iron Range won 5-2"],
    ["away", "n-19", "Tanaka sits at 98 career points", "Would be the sixth Mariner to 100"],
    ["home", "i-11", "Castillo had a hat trick on Dec 12", "All 3 came in the third period"],
    ["away", "n-16", "Cruz has scored in 6 straight", "9 goals in that stretch"],
    ["home", "i-4", "Pruitt runs a 28.6% power play", "12 of his assists came with the man up"],
    ["away", "n-30", "Brennan has 3 shutouts", "The team record for a season is 4"],
  ],
};

const TEAMS: Record<FakeSport, () => [LiveTeam, LiveTeam]> = {
  basketball: () => [
    build(
      "basketball",
      "away",
      "w",
      "Westview",
      "Wolves",
      "#1b6e3a",
      "Central",
      [
        {
          kinds: ["hoops"],
          low: 0.5,
          players: [
            "*3|Marcus|Bell|G|Sr.",
            "*11|DeShawn|Okafor|F|Sr.|oh-KAH-for",
            "*5|Tyler|Reyes|G|Jr.|RAY-ess",
            "*34|Elijah|Watts|C|Sr.",
            "*22|Jordan|Kim|G|So.",
          ],
        },
        {
          kinds: ["hoops"],
          top: 0.4,
          low: 0.1,
          players: [
            "1|Noah|Fischer|G|Jr.",
            "15|Andre|Mbeki|F|So.|em-BEH-kee",
            "20|Cole|Hansen|F|Jr.",
            "24|Isaiah|Grant|G|Fr.",
            "44|Luke|Dvorak|C|Jr.|duh-VOR-ak",
            "12|Owen|Castellano|G|So.|kas-tell-AH-no",
          ],
        },
      ],
      { "3": ["Committed to a D2 school in October"] },
    ),
    build(
      "basketball",
      "home",
      "c",
      "Central",
      "Cougars",
      "#7d1f2e",
      "Westview",
      [
        {
          kinds: ["hoops"],
          low: 0.5,
          players: [
            "*2|Jalen|Price|G|Sr.",
            "*13|Caleb|Nwosu|F|Sr.|WOH-soo",
            "*10|Mateo|Herrera|G|Jr.",
            "*21|Ryan|O'Brien|F|Jr.",
            "*32|Grant|Albrecht|C|Sr.|ALL-brekt",
          ],
        },
        {
          kinds: ["hoops"],
          top: 0.4,
          low: 0.1,
          players: [
            "4|Devin|Shaw|G|So.",
            "12|Sam|Patel|G|Jr.",
            "23|Owen|Kowalski|F|So.|koh-WALL-skee",
            "30|Miles|Turner|F|Jr.",
            "50|Ben|Ostrowski|C|Fr.|oh-STROV-skee",
          ],
        },
      ],
      { "13": ["First Central player to sign D2 since 2019"] },
    ),
  ],
  baseball: () => [
    build(
      "baseball",
      "away",
      "r",
      "Rancho Vista",
      "Rams",
      "#b4531a",
      "Mesa Verde",
      [
        {
          kinds: ["bat"],
          players: [
            "*8|Kenji|Sato|2B|Jr.|SAH-toh",
            "*5|Andrés|Morales|SS|Sr.",
            "*27|Darius|Jackson|CF|Sr.",
            "*19|Erik|Lindqvist|1B|Jr.|LIND-kvist",
            "*3|Mason|Cruz|C|Sr.",
            "*14|Chidi|Obi|LF|So.|CHEE-dee OH-bee",
            "*22|Luke|Becker|3B|Jr.",
            "*10|Rafael|Silva|RF|Jr.",
            "*6|Tanner|Hughes|DH|Fr.",
          ],
        },
        { kinds: ["bat"], low: 0.05, players: ["2|Wes|Dalton|OF|So.", "16|Nico|Farrell|IF|Jr."] },
        { kinds: ["bat", "pitch"], low: 0.4, players: ["33|Ty|Young|P/1B|Jr."] },
        { kinds: ["pitch"], players: ["17|Marco|De La Cruz|LHP|Sr.", "25|Jun|Park|RHP|So.", "41|Reed|Vandermeer|RHP|Jr."] },
      ],
      { "5": ["Signed his college letter in November"] },
    ),
    build("baseball", "home", "m", "Mesa Verde", "Coyotes", "#125f6b", "Rancho Vista", [
      {
        kinds: ["bat"],
        players: [
          "*2|Mateo|Alvarez|CF|Sr.",
          "*7|Tyler|Nguyen|SS|Jr.|WIN",
          "*12|Josiah|Oyelaran|C|Sr.|oh-yeh-LAR-on",
          "*24|Brady|Kowalczyk|1B|Sr.|koh-WALL-chick",
          "*15|Diego|Ramírez|3B|Jr.",
          "*9|Cole|Whitaker|LF|Jr.",
          "*33|Ethan|Brooks|DH|So.",
          "*4|Isaiah|Thompson|RF|Jr.",
          "*11|Lucas|Ferreira|2B|So.|feh-RAY-rah",
        ],
      },
      { kinds: ["bat"], low: 0.05, players: ["1|Pete|Lawson|IF|Fr.", "20|Aaron|Mills|OF|Jr.", "28|Gus|Hartley|C|So."] },
      {
        kinds: ["pitch"],
        players: ["18|Aiden|Castellanos|RHP|Jr.|kas-teh-YAH-nohs", "21|Noah|Park|LHP|Sr.", "30|Gavin|Reyes|RHP|Jr.", "36|Sean|Doyle|LHP|So."],
      },
    ]),
  ],
  football: () => [
    build(
      "football",
      "away",
      "l",
      "Lincoln",
      "Lions",
      "#1f3a78",
      "Valley",
      [
        { kinds: ["pass", "rush"], players: ["*9|Wyatt|Lund|QB|Sr."] },
        { kinds: ["rush"], players: ["*15|Gavin|Ostrowski|RB|Sr.|oh-STROV-skee", "28|Quinn|Tanaka|RB|Jr.|tah-NAH-kah", "*33|Nate|Hollis|FB|So."] },
        { kinds: ["rec"], players: ["*2|Rhys|Ruiz|WR|Sr.", "*18|Blake|Gallagher|WR|Jr.", "*14|Grant|Sorensen|WR|Jr."] },
        { kinds: ["rec", "def"], players: ["*22|Isaiah|Whitfield|WR/CB|Sr."] },
        {
          kinds: ["def"],
          players: [
            "*94|Silas|Ellison|DL|Sr.",
            "*70|Seth|Becker|DL|Jr.",
            "*91|Omar|Haddad|DL|Sr.|hah-DAHD",
            "*44|Marcus|Abernathy|LB|Sr.",
            "*50|Jalen|Cruz|LB|Jr.",
            "*36|Caleb|Moreau|LB|So.|mor-OH",
            "*55|Dane|Pruitt|LB|Jr.",
          ],
        },
        { kinds: ["def"], players: ["*6|Cole|Vasquez|CB|Jr.", "*21|Andre|Oyelaran|S|Sr.|oh-yeh-LAR-on", "*26|Drew|Lindgren|S|Jr."] },
        { kinds: ["kick"], players: ["*47|Tyler|Nakamura|K|Jr.|nah-kah-MOO-rah"] },
        { kinds: ["punt"], players: ["*39|Jaden|Brennan|P|Sr."] },
        { kinds: [], players: ["*72|Beau|Kaczmarek|LT|Sr.|kaz-MAR-ek", "*64|Hugo|Lindahl|C|Jr."] },
      ],
      { "9": ["Three-year starter, 24-6 as the starter"], "72": ["6-5, 290. Three-year starter at left tackle"] },
    ),
    build("football", "home", "v", "Valley", "Vikings", "#a02828", "Lincoln", [
      { kinds: ["pass", "rush"], players: ["*7|Ben|Brandt|QB|Jr."] },
      { kinds: ["rush"], players: ["*69|Eli|Delgado|RB|Sr.", "32|Reid|Quintero|RB|Jr.|keen-TEH-roh"] },
      {
        kinds: ["rec"],
        players: ["*1|Mateo|Marsh|WR|Sr.", "*20|Bryce|Prescott|WR|Jr.", "*11|Jonah|Achebe|WR|So.|ah-CHAY-bay", "*85|Mason|Okonkwo|TE|Sr.|oh-KON-kwoh"],
      },
      {
        kinds: ["def"],
        players: [
          "*81|Miles|Fairbanks|DL|Sr.",
          "*90|Owen|Harlan|DL|Jr.",
          "*58|Theo|Novak|LB|Sr.",
          "*15|Devin|Castillo|LB|Jr.",
          "*57|Zion|Iwu|LB|So.|EE-woo",
          "*99|Trent|Mercer|DL|Jr.",
          "*52|Joel|Baptiste|LB|Sr.|bap-TEEST",
        ],
      },
      {
        kinds: ["def"],
        players: ["*4|Tre|Holloway|CB|Jr.", "*24|Logan|Sato|CB|Sr.|SAH-toh", "*8|Ryan|Petrakis|S|Jr.|peh-TRAH-kis", "*31|Noah|Adeyemi|S|Sr.|ah-deh-YEH-mee"],
      },
      { kinds: ["kick"], players: ["*29|Diego|Ferreira|K|Sr.|feh-RAY-rah"] },
      { kinds: ["punt"], players: ["*13|Ethan|Dvorak|P|Jr.|duh-VOR-ak"] },
      { kinds: [], players: ["*75|Walt|Bergstrom|LT|Sr."] },
    ]),
  ],
  volleyball: () => [
    build("volleyball", "away", "h", "Harbor Point", "Herons", "#0f5f73", "Summit", [
      {
        kinds: ["volley"],
        low: 0.3,
        players: [
          "*12|Greta|Lindholm|OH|Sr.",
          "*5|Maya|Brooks|MB|Jr.",
          "*10|Tess|Calloway|S|Sr.",
          "*7|Ama|Osei|OPP|Jr.|oh-SAY",
          "*21|Dani|Ferraro|OH|So.",
          "*18|Kate|Winslow|MB|Sr.",
        ],
      },
      { kinds: ["volley"], low: 0, players: ["*2|Lily|Nakagawa|L|Jr.|nah-kah-GAH-wah"] },
      {
        kinds: ["volley"],
        top: 0.4,
        low: 0.1,
        players: ["4|Jo|Pacheco|DS|So.", "8|Erin|Holt|S|Fr.", "15|Nora|Dietrich|OH|Jr.|DEE-trick", "16|Bea|Lawson|MB|So.", "23|Ivy|Chen|DS|Jr."],
      },
    ]),
    build(
      "volleyball",
      "home",
      "f",
      "Summit",
      "Falcons",
      "#5b3a8c",
      "Harbor Point",
      [
        {
          kinds: ["volley"],
          low: 0.3,
          players: [
            "*9|Sofia|Marquez|OH|Sr.",
            "*14|Anna|Vanderberg|MB|Sr.",
            "*6|Riley|Pope|S|Jr.",
            "*11|Zoe|Achterberg|OPP|Jr.|AHK-ter-berg",
            "*20|Hana|Kimura|OH|So.",
            "*17|Claire|Dobson|MB|Jr.",
          ],
        },
        { kinds: ["volley"], low: 0, players: ["*3|Yuki|Imai|L|Sr.|ee-MY"] },
        {
          kinds: ["volley"],
          top: 0.4,
          low: 0.1,
          players: ["1|Paige|Romero|DS|Jr.", "8|Leah|Stern|S|So.", "13|Mia|Kowalski|OH|Fr.|koh-WALL-skee", "19|Tara|Quinn|MB|So.", "22|Elle|Bishop|OPP|Jr."],
        },
      ],
      { "9": ["Plays club with Lindholm in the summer"] },
    ),
  ],
  ice_hockey: () => [
    build("ice_hockey", "away", "n", "North Shore", "Mariners", "#125f6b", "Iron Range", [
      {
        kinds: ["skate"],
        players: [
          "*16|Jalen|Cruz|LW|Sr.",
          "*19|Quinn|Tanaka|C|Sr.|tah-NAH-kah",
          "*23|Andre|Oyelaran|RW|Jr.|oh-yeh-LAR-on",
          "18|Ethan|Dvorak|LW|Jr.|duh-VOR-ak",
          "8|Blake|Gallagher|C|Sr.",
          "10|Silas|Ellison|RW|So.",
          "27|Drew|Lindgren|LW|Jr.",
          "12|Grant|Sorensen|C|So.",
          "21|Mateo|Marsh|RW|Jr.",
        ],
      },
      {
        kinds: ["skate"],
        players: [
          "*5|Kai|Mbeki|LD|Sr.|em-BEH-kee",
          "*36|Mason|Okonkwo|RD|Jr.|oh-KON-kwoh",
          "6|Marcus|Abernathy|LD|Jr.",
          "37|Diego|Ferreira|RD|Sr.|feh-RAY-rah",
          "20|Noah|Adeyemi|LD|So.|ah-deh-YEH-mee",
          "9|Logan|Sato|RD|Fr.|SAH-toh",
        ],
      },
      { kinds: ["goal"], players: ["*30|Jaden|Brennan|G|Sr.", "35|Tyler|Nakamura|G|So.|nah-kah-MOO-rah"] },
    ]),
    build(
      "ice_hockey",
      "home",
      "i",
      "Iron Range",
      "Miners",
      "#82561b",
      "North Shore",
      [
        {
          kinds: ["skate"],
          players: [
            "*17|Luke|Kowalczyk|LW|Sr.|koh-WALL-chick",
            "*11|Devin|Castillo|C|Jr.",
            "*26|Seth|Becker|RW|Sr.",
            "14|Miles|Fairbanks|LW|Jr.",
            "40|Ryan|Petrakis|C|Sr.|peh-TRAH-kis",
            "71|Wyatt|Lund|RW|So.",
            "47|Nate|Reyes|LW|So.",
            "15|Caleb|Moreau|C|Jr.|mor-OH",
            "22|Aaron|Kim|RW|Jr.",
          ],
        },
        {
          kinds: ["skate"],
          players: [
            "*4|Bryce|Pruitt|LD|Sr.",
            "*46|Eli|Delgado|RD|Sr.",
            "2|Rhys|Ruiz|LD|Jr.",
            "28|Sam|Nguyen|RD|Jr.|WIN",
            "55|Cole|Vasquez|LD|So.",
            "7|Owen|Haddad|RD|Jr.|hah-DAHD",
          ],
        },
        { kinds: ["goal"], players: ["*31|Reid|Quintero|G|Sr.|keen-TEH-roh", "1|Theo|Novak|G|Fr."] },
      ],
      { "11": ["Older brother captained the 2022 team"] },
    ),
  ],
};

/** More about each team, true of any sport: they fill its storyline board to the 12 it holds. */
const ANY: [headline: string, support: string][] = [
  ["Six seniors are playing their last season", "Four of them have started since they were sophomores"],
  ["The captains are cousins", "Their fathers played here together in 1998"],
  ["This is the 50th meeting", "The first was in 1961"],
  ["The bench was a man short all November", "Everyone has been cleared since"],
  ["The coach played for this school", "Class of 1996, and an all-league pick twice"],
  ["The team raised $9,000 for the food bank", "Every player worked a Saturday shift"],
  ["The bus ride was two hours", "The longest trip of the league season"],
  ["Three freshmen made the varsity", "The most since 2009"],
  ["The trophy is a painted oar", "It has changed hands six times in ten years"],
  ["The team has a 3.6 grade average", "Best of any team at the school"],
  ["Two brothers are on the roster", "A third played here until 2024"],
  ["The school opened in 1957", "It has kept the same colors since"],
];

/** How much was uploaded. `some`: a full home team against an away team with a roster and three past games, one never scored. `none`: two rosters and nothing else. */
export type FakeData = "full" | "some" | "none";
export const FAKE_DATA: readonly FakeData[] = ["full", "some", "none"];

const rosterOnly = (team: LiveTeam): LiveTeam => ({
  ...team,
  record: null,
  streak: null,
  numbers: [],
  coach: null,
  storylines: [],
  results: [],
  // A roster has their sizes: with no numbers, it's what their box says.
  players: team.players.map((player, i) => ({
    ...player,
    height: `${5 + (i % 2)}'${(i * 5) % 12}"`,
    weight: String(150 + ((i * 17) % 80)),
    lead: [],
    more: [],
    season: [],
    games: [],
    facts: [],
  })),
});
const someOf = (team: LiveTeam): LiveTeam => {
  const past = team.results.filter((g) => g.when === "past").slice(-3);
  const results = [...past.map((g, i) => (i === 1 ? { ...g, result: null } : g)), ...team.results.filter((g) => g.when !== "past").slice(0, 2)];
  return { ...rosterOnly(team), record: "1-1", results };
};

/** A sport's made-up game as the live screen gets it. */
export function fakeGame(sport: FakeSport, layout: LayoutKey = "boxes", data: FakeData = "full"): LiveGame {
  if (data !== "full") {
    const game = fakeGame(sport, layout);
    const rail = data === "none" ? [] : game.rail.filter((story) => story.side === "home");
    return {
      ...game,
      away: data === "none" ? rosterOnly(game.away) : someOf(game.away),
      home: data === "none" ? rosterOnly(game.home) : game.home,
      rail,
      stories: { away: [], home: data === "none" ? [] : game.stories.home },
    };
  }
  const [away, home] = TEAMS[sport]();
  const said = SAID[sport].map(([side, playerId, headline, support], i) => ({ key: `fake:${i}`, headline, support, side, playerId }) as Storyline);
  const fill = (["away", "home"] as const).flatMap((side) => {
    const room = PINNED_PER_TEAM - storiesOn(said, side).length;
    const lines = side === "away" ? ANY.slice(0, room) : ANY.slice(-room);
    return lines.map(([headline, support], i) => ({ key: `fake:${side}:${i}`, headline, support, side, playerId: null }) as Storyline);
  });
  const pinned = [...said, ...fill];
  return {
    id: `demo-${sport}`,
    sport,
    neutral: false,
    date: PLANS[sport].today,
    away,
    home,
    layout,
    builtIn: layout,
    boards: [],
    // The styleguide opens tiles itself; it never listens.
    voice: { home: [], away: [], picks: [] },
    rail: onRail(pinned),
    stories: { home: onAir(pinned, "home"), away: onAir(pinned, "away") },
    orders: NO_ORDERS,
  };
}

/** More made-up surnames, for a roster bigger than the usual. */
const MORE =
  "Alder Birch Castellanos Dunmore Eastwick Fontaine Garrity Hollander Ingram Jessup Kingsley Larkin Montgomery Norwood Ormond Pemberton Quigley Rutherford Stanhope Thackeray Underhill Vandermeer Wainwright Yarborough".split(
    " ",
  );

/** The same game with this many players a team: each extra one is a backup, at a real one's position with their numbers. */
export function crowded(game: LiveGame, size: number): LiveGame {
  const fill = (team: LiveTeam): LiveTeam => {
    const extra = Array.from({ length: Math.max(0, size - team.players.length) }, (_, i) => {
      const like = team.players[i % team.players.length];
      const last = MORE[i % MORE.length];
      return {
        ...like,
        id: `${team.side}-more-${i}`,
        last,
        jersey: String((i * 7 + 3) % 100),
        who: `${last.toLowerCase()}|more-${i}`,
        respelling: "",
        facts: [],
        starter: false,
      };
    });
    return { ...team, players: [...team.players, ...extra] };
  };
  return { ...game, away: fill(game.away), home: fill(game.home) };
}

const LONG_OPPONENTS = ["Pine Hollow", "Northwest Catholic", "Harlow Bay", "St. Bartholomew's", "Mount Pleasant West", "Tolland Ridge"];
const LONG_PLAYERS = ["Papadopoulos-Fitz", "Vandenberghe", "Oyelaran-Whitcombe", "Wojciechowski", "De la Rosa"];

/** The same game with names as long as real ones get: nothing on the board may be cut off (Jed, Dec 30). */
const LONGEST_OPPONENTS = ["Northwest Regional Christian Academy", "Mesa", "Rancho Santa Margarita Catholic"];

/** `most`: schools and opponents that need two lines. */
export function longNames(game: LiveGame, most = false): LiveGame {
  const opponents = most ? LONGEST_OPPONENTS : LONG_OPPONENTS;
  const long = (team: LiveTeam, school: string, mascot: string, coach: string): LiveTeam => ({
    ...team,
    school,
    mascot,
    coach,
    results: team.results.map((g, i) => ({ ...g, opponent: opponents[i % opponents.length] })),
    players: team.players.map((player, i) => (i % 3 ? player : { ...player, last: LONG_PLAYERS[(i / 3) % LONG_PLAYERS.length], first: "Christopher" })),
  });
  return {
    ...game,
    away: long(game.away, "Ashford Glen", "Thunderbirds", "Alexandra Whitfield"),
    home: long(game.home, most ? "Rancho Santa Margarita" : "Northwest Catholic", "Crusaders", "Maximilian Brandt"),
  };
}

/** Who is open in the "open" screenshots: one per team. */
export const OPENED: Record<FakeSport, string[]> = {
  basketball: ["w-11", "c-13"],
  baseball: ["r-5", "m-18"],
  football: ["l-9", "v-4"],
  volleyball: ["h-7", "f-3"],
  ice_hockey: ["n-19", "i-11"],
};
