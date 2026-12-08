import { type BoardPlayer, type BoardTeam, type GameResult, type OpenTile, type Slot, teamColors } from "./mockBoard";

// Made-up games for the football, volleyball, baseball and ice hockey board
// mockups (Jed, Dec 3). Every school, coach and player is invented; the
// numbers come from a seeded generator so the pictures stay the same.

type Stat = { label: string; value: string };

function seeded(seed: number) {
  let s = seed;
  return () => (s = (s * 1664525 + 1013904223) >>> 0) / 4294967296;
}

const BOYS =
  "Aiden Brody Caleb Dante Elijah Finn Gavin Hector Isaiah Jalen Kai Landon Mateo Nolan Owen Parker Rowan Silas Tobias Uriel Victor Wyatt Xavier Yusuf Zane Andre Bennett Cruz Desmond Emmett Felix Grady Hudson Ivan Jonah Kellan Luca Marcus Nico Oscar Pierce Reid Santiago Theo Wesley Cole Declan Ezra Jace Rafael".split(
    " ",
  );
const GIRLS =
  "Ava Brielle Camila Delaney Elena Fiona Gianna Harper Imani Jada Kenna Leilani Maya Nora Olivia Paige Reese Sienna Talia Vivian Whitney Ximena Yara Zoe Addison Bianca Callie".split(
    " ",
  );

/** Last names, some hard to say, with how to say them. */
const LAST: [string, string | null][] = [
  ["Adeyemi", "ah-DAY-eh-mee"],
  ["Bouchard", "boo-SHARD"],
  ["Castellanos", null],
  ["Delacroix", "DEL-uh-kwah"],
  ["Eskridge", null],
  ["Fonoti", "foh-NOH-tee"],
  ["Gutierrez", null],
  ["Haugen", "HOW-gen"],
  ["Iwasaki", null],
  ["Jablonski", null],
  ["Kowalewski", "koh-vah-LEF-skee"],
  ["Laurent", null],
  ["Nakamura", null],
  ["Okonkwo", "oh-KONG-kwoh"],
  ["Pellegrino", null],
  ["Quintanilla", "keen-tah-NEE-yah"],
  ["Rasmussen", null],
  ["Sandoval", null],
  ["Tafuna", "tah-FOO-nah"],
  ["Underwood", null],
  ["Villanueva", null],
  ["Whitaker", null],
  ["Xiong", "SHONG"],
  ["Yarborough", null],
  ["Zielinski", "zhuh-LIN-skee"],
  ["Albright", null],
  ["Brennan", null],
  ["Carmichael", null],
  ["Dominguez", null],
  ["Ellsworth", null],
  ["Fairbanks", null],
  ["Galloway", null],
  ["Hollis", null],
  ["Ingram", null],
  ["Jessup", null],
  ["Kimball", null],
  ["Lindgren", null],
  ["Marchetti", "mar-KET-ee"],
  ["Novak", null],
  ["Oduya", "oh-DOO-yah"],
  ["Prescott", null],
  ["Reinholt", null],
  ["Sorensen", null],
  ["Thibodeaux", "TIB-uh-doh"],
  ["Ulloa", "oo-YO-ah"],
  ["Vasko", null],
  ["Wendell", null],
  ["Yancey", null],
  ["Zamora", null],
  ["Achterberg", "AHK-ter-berg"],
  ["Benavides", null],
  ["Cuthbert", null],
  ["Dufresne", "doo-FRAYN"],
  ["Esposito", null],
  ["Fitzhugh", null],
  ["Grabowski", null],
  ["Halvorsen", null],
  ["Ibarra", null],
  ["Juarez", null],
  ["Kaczmarek", "KATCH-mar-ek"],
  ["Lockhart", null],
  ["Mendenhall", null],
  ["Ostrowski", null],
  ["Prendergast", null],
  ["Rutledge", null],
  ["Stanislaus", null],
  ["Treadwell", null],
  ["Upshaw", null],
  ["Vance", null],
  ["Worthington", null],
  ["Abernethy", null],
  ["Bjornstad", "BYORN-stad"],
  ["Crisologo", null],
  ["Dimitriou", "dih-MEE-tree-oo"],
  ["Eberhardt", null],
  ["Faleolo", "fah-lay-OH-loh"],
  ["Giordano", null],
  ["Hakimi", null],
  ["Ivanovic", "ee-VAH-noh-vich"],
  ["Kealoha", "kay-ah-LOH-hah"],
];

const OPPONENTS = [
  "Harlow Bay",
  "Pine Hollow",
  "Briar Point",
  "Tolland Ridge",
  "Elmwood Park",
  "Fairhaven",
  "Granite Hills",
  "Stonegate",
  "Millbrook",
  "Westbrook",
  "Cedar Falls",
  "Larkspur",
  "Redfield",
  "Oak Terrace",
];

type Spec = { jersey: string; pos: string; starter: boolean; lead: Stat[]; more?: Stat[]; facts?: string[] };

function buildTeam(o: {
  key: string;
  school: string;
  mascot: string;
  color: string;
  coach: string | null;
  storylines: string[];
  record: [number, number];
  league: [number, number];
  numbers: Stat[];
  seed: number;
  girls?: boolean;
  firstLast: number;
  players: Spec[];
  slots: Slot[];
  today: string;
  scores: (r: () => number) => [number, number];
}): BoardTeam {
  const r = seeded(o.seed);
  const firsts = o.girls ? GIRLS : BOYS;
  const grades = ["Sr.", "Jr.", "So.", "Fr."];
  const players: BoardPlayer[] = o.players.map((p, i) => {
    const [last, say] = LAST[(o.firstLast + i) % LAST.length];
    const inches = (o.girls ? 64 : 68) + Math.floor(r() * 9);
    return {
      jersey: p.jersey,
      first: firsts[(o.firstLast + i * 5) % firsts.length],
      last,
      position: p.pos,
      grade: grades[Math.floor(r() * 4)],
      height: `${Math.floor(inches / 12)}-${inches % 12}`,
      weight: o.girls ? "" : String(150 + Math.floor(r() * 110)),
      respelling: say,
      starter: p.starter,
      facts: p.facts ?? [],
      lead: p.lead,
      more: p.more ?? [],
      gp: 10,
      lastGame: "",
      seasonHigh: "",
    };
  });
  const opponents = OPPONENTS.filter((x) => x !== o.school);
  // The games played so far, then tonight's (bold on the board), then the rest.
  const played = o.record[0] + o.record[1];
  const wins = new Set<number>();
  while (wins.size < o.record[0]) wins.add(Math.floor(r() * played));
  const [m, d] = o.today.split("/").map(Number);
  const results: GameResult[] = Array.from({ length: played + 3 }, (_, i) => {
    const day = new Date(2026, m - 1, d + (i - played) * 7);
    const date = `${day.getMonth() + 1}/${day.getDate()}`;
    if (i >= played) return { date, opponent: opponents[(o.seed + i) % opponents.length], site: i % 2 ? "at" : "vs", result: null, league: true };
    const [a, b] = o.scores(r);
    const [hi, lo] = a >= b ? [a, b] : [b, a];
    const won = wins.has(i);
    return {
      date,
      opponent: opponents[(o.seed + i) % opponents.length],
      site: i % 2 ? "at" : "vs",
      result: `${won ? "W" : "L"} ${won ? hi : lo}-${won ? lo : hi}`,
      league: i % 3 !== 0,
    };
  });
  return {
    key: o.key,
    school: o.school,
    mascot: o.mascot,
    color: o.color,
    ...teamColors(o.color),
    record: `${o.record[0]}-${o.record[1]}`,
    league: `${o.league[0]}-${o.league[1]}`,
    streak: "W2",
    ppg: o.numbers[0]?.value ?? "",
    oppPpg: o.numbers[1]?.value ?? "",
    coach: o.coach,
    storylines: o.storylines,
    results,
    players,
    numbers: o.numbers,
    slots: o.slots,
  };
}

const n = (r: () => number, lo: number, hi: number) => lo + Math.floor(r() * (hi - lo + 1));
const s = (label: string, value: string | number): Stat => ({ label, value: String(value) });

// ---------------------------------------------------------------------------
// Football: offense and defense two-deep, by position group (Jed's spotting
// board: OL, QB, RB, WR, TE, K/P; DL, LB, DB, returners).
// ---------------------------------------------------------------------------

type Role = "QB" | "RB" | "WR" | "TE" | "OL" | "DL" | "LB" | "DB" | "K" | "P";

function footballStats(role: Role, starter: boolean, r: () => number): { lead: Stat[]; more: Stat[] } {
  const k = starter ? 1 : 0.3;
  const big = (lo: number, hi: number) => Math.round(n(r, lo, hi) * k);
  switch (role) {
    case "QB": {
      const att = big(150, 260);
      return {
        lead: [s("YDS", big(1400, 2600).toLocaleString("en-US")), s("TD", big(12, 28)), s("C-A", `${Math.round(att * 0.62)}-${att}`), s("INT", n(r, 1, 8))],
        more: [s("RUSH", big(150, 520)), s("RTD", big(1, 7))],
      };
    }
    case "RB":
      return {
        lead: [s("CAR", big(90, 190)), s("YDS", big(500, 1300).toLocaleString("en-US")), s("TD", big(5, 18)), s("AVG", (4 + r() * 3).toFixed(1))],
        more: [s("REC", big(5, 25)), s("LNG", n(r, 30, 80))],
      };
    case "WR":
    case "TE":
      return {
        lead: [s("REC", big(15, 60)), s("YDS", big(200, 950)), s("TD", big(2, 12)), s("LNG", n(r, 25, 75))],
        more: [s("AVG", (10 + r() * 8).toFixed(1))],
      };
    case "OL":
      return { lead: [s("PANC", big(6, 30)), s("GP", 10)], more: [] };
    case "DL":
    case "LB":
      return { lead: [s("TKL", big(30, 95)), s("TFL", big(4, 16)), s("SCK", big(1, 9))], more: [s("FF", n(r, 0, 3))] };
    case "DB":
      return { lead: [s("TKL", big(20, 60)), s("INT", big(1, 6)), s("PD", big(3, 12))], more: [] };
    case "K":
      return { lead: [s("FG", `${n(r, 6, 11)}/${n(r, 11, 14)}`), s("PAT", `${n(r, 30, 42)}/${n(r, 42, 44)}`), s("LNG", n(r, 38, 49))], more: [] };
    case "P":
      return { lead: [s("PUNTS", n(r, 20, 38)), s("AVG", (34 + r() * 8).toFixed(1)), s("IN20", n(r, 5, 14))], more: [] };
  }
}

/** [group, slot label, role, jersey, starter]; a two-way player is listed in both units. */
type FootballSpot = [string, string, Role, string, boolean];

const OFFENSE_SPOTS = (j: string[]): FootballSpot[] => [
  ["OL", "LT", "OL", j[0], true],
  ["OL", "LG", "OL", j[1], true],
  ["OL", "C", "OL", j[2], true],
  ["OL", "RG", "OL", j[3], true],
  ["OL", "RT", "OL", j[4], true],
  ["OL", "OL", "OL", j[5], false],
  ["OL", "OL", "OL", j[6], false],
  ["QB", "QB", "QB", j[7], true],
  ["QB", "QB", "QB", j[8], false],
  ["RB", "RB", "RB", j[9], true],
  ["RB", "RB", "RB", j[10], false],
  ["WR", "X", "WR", j[11], true],
  ["WR", "Z", "WR", j[12], true],
  ["WR", "H", "WR", j[13], true],
  ["WR", "WR", "WR", j[14], false],
  ["TE", "TE", "TE", j[15], true],
  ["TE", "TE", "TE", j[16], false],
  ["K/P", "K", "K", j[17], true],
  ["K/P", "P", "P", j[18], true],
];
const DEFENSE_SPOTS = (j: string[]): FootballSpot[] => [
  ["DL", "DE", "DL", j[0], true],
  ["DL", "DT", "DL", j[1], true],
  ["DL", "DT", "DL", j[2], true],
  ["DL", "DE", "DL", j[3], true],
  ["DL", "DL", "DL", j[4], false],
  ["DL", "DL", "DL", j[5], false],
  ["LB", "WLB", "LB", j[6], true],
  ["LB", "MLB", "LB", j[7], true],
  ["LB", "SLB", "LB", j[8], true],
  ["LB", "LB", "LB", j[9], false],
  ["DB", "CB", "DB", j[10], true],
  ["DB", "FS", "DB", j[11], true],
  ["DB", "SS", "DB", j[12], true],
  ["DB", "CB", "DB", j[13], true],
  ["DB", "DB", "DB", j[14], false],
  ["DB", "DB", "DB", j[15], false],
  ["KR/PR", "KR", "RB", j[16], true],
  ["KR/PR", "PR", "WR", j[17], true],
];

function footballTeam(o: {
  key: string;
  school: string;
  mascot: string;
  color: string;
  coach: string | null;
  storylines: string[];
  seed: number;
  firstLast: number;
  offense: string[];
  defense: string[];
  record: [number, number];
  league: [number, number];
  numbers: Stat[];
  facts: Record<string, string[]>;
}): BoardTeam {
  const r = seeded(o.seed + 7);
  const spots = [...OFFENSE_SPOTS(o.offense).map((x) => ["offense", ...x] as const), ...DEFENSE_SPOTS(o.defense).map((x) => ["defense", ...x] as const)];
  const byJersey = new Map<string, Spec>();
  for (const [, , , role, jersey, starter] of spots) {
    const known = byJersey.get(jersey);
    const pos: string = role;
    if (known) {
      if (!known.pos.split("/").includes(pos)) known.pos = `${known.pos}/${pos}`;
      if (starter) known.starter = true;
      continue;
    }
    byJersey.set(jersey, { jersey, pos, starter, ...footballStats(role, starter, r), facts: o.facts[jersey] });
  }
  return buildTeam({
    ...o,
    today: "12/4",
    players: [...byJersey.values()],
    slots: spots.map(([unit, group, label, , jersey, starter]) => ({ unit, group, label, jersey, starter })),
    scores: (rr) => [n(rr, 14, 49), n(rr, 0, 35)],
  });
}

const FOOTBALL_AWAY = footballTeam({
  key: "otters",
  school: "Larkspur",
  mascot: "Otters",
  color: "#0b6e4f",
  coach: "Coach Wendell Prater",
  storylines: ["Jablonski has 1,000 rushing yards in 9 games", "Otters allow 9 points a game since October", "First semifinal in school history"],
  seed: 11,
  firstLast: 0,
  offense: ["50", "64", "55", "71", "77", "68", "60", "7", "12", "22", "28", "1", "4", "11", "84", "88", "81", "39", "38"],
  defense: ["90", "95", "97", "93", "99", "92", "44", "52", "40", "48", "21", "2", "9", "24", "26", "31", "28", "4"],
  record: [10, 2],
  league: [6, 0],
  numbers: [s("PPG", "34.1"), s("Allowed", "13.6"), s("Rush/G", "212"), s("Pass/G", "141"), s("TO +/-", "+9")],
  facts: {
    "7": ["Three-year starter", "Threw for 4 TDs vs Redfield"],
    "22": ["1,000 yards in 9 games", "Also plays safety"],
    "52": ["Leads team with 88 tackles"],
  },
});

const FOOTBALL_HOME = footballTeam({
  key: "foxes",
  school: "Cedar Falls",
  mascot: "Foxes",
  color: "#a4161a",
  coach: "Coach Imelda Garza-Holt",
  storylines: [],
  seed: 29,
  firstLast: 40,
  offense: ["51", "62", "58", "73", "75", "66", "70", "10", "14", "5", "33", "3", "8", "17", "19", "85", "87", "45", "46"],
  defense: ["91", "94", "96", "98", "90", "99", "42", "54", "35", "47", "6", "23", "25", "29", "27", "30", "5", "3"],
  record: [11, 1],
  league: [5, 1],
  numbers: [s("PPG", "38.7"), s("Allowed", "17.2"), s("Rush/G", "148"), s("Pass/G", "251"), s("TO +/-", "+4")],
  facts: { "10": ["Committed to Northgate State", "38 TD passes"], "3": ["Returned 3 punts for TDs"] },
});

/** Larkspur has the ball: its offense against Cedar Falls' defense. #22 open, then Cedar Falls' #54 (newest). */
export const FOOTBALL = {
  away: FOOTBALL_AWAY,
  home: FOOTBALL_HOME,
  today: "12/4",
  ball: "otters",
  open: [
    { team: "otters", jersey: "22", newest: false },
    { team: "foxes", jersey: "54", newest: true },
  ] satisfies OpenTile[],
};

// ---------------------------------------------------------------------------
// Volleyball: six starters in serving order (I to VI), the libero apart, then
// the bench in number order.
// ---------------------------------------------------------------------------

function volleyTeam(o: {
  key: string;
  school: string;
  mascot: string;
  color: string;
  coach: string | null;
  storylines: string[];
  seed: number;
  firstLast: number;
  jerseys: string[];
  record: [number, number];
  league: [number, number];
  numbers: Stat[];
  facts: Record<string, string[]>;
}): BoardTeam {
  const r = seeded(o.seed);
  const order = ["S", "OH", "MB", "OPP", "OH", "MB"];
  const specs: Spec[] = o.jerseys.map((jersey, i) => {
    const pos = i < 6 ? order[i] : i === 6 ? "L" : (["DS", "OH", "MB", "S", "OPP", "DS", "OH"][i - 7] ?? "DS");
    const starter = i < 7;
    const kills = pos === "OH" || pos === "OPP" || pos === "MB" ? (starter ? 2.2 + r() * 2.4 : r() * 1.2) : r() * 0.4;
    return {
      jersey,
      pos,
      starter,
      lead: [
        s("K/S", kills.toFixed(1)),
        s("DIG/S", (pos === "L" || pos === "DS" ? 3 + r() * 2 : r() * 2.2).toFixed(1)),
        s("ACE", n(r, 2, 31)),
        s("BLK", pos === "MB" ? n(r, 40, 90) : n(r, 0, 25)),
      ],
      more: [s("AST/S", (pos === "S" ? 8 + r() * 3 : r() * 0.6).toFixed(1)), s("HIT%", `.${String(n(r, 120, 380)).padStart(3, "0")}`)],
      facts: o.facts[jersey],
    };
  });
  const zones = ["I", "II", "III", "IV", "V", "VI"];
  return buildTeam({
    ...o,
    girls: true,
    today: "11/7",
    players: specs,
    slots: specs.map((p, i) => ({
      unit: "lineup",
      group: i < 6 ? "rotation" : i === 6 ? "libero" : "bench",
      label: i < 6 ? zones[i] : i === 6 ? "L" : p.pos,
      jersey: p.jersey,
      starter: i < 7,
    })),
    scores: (rr) => [3, n(rr, 0, 2)],
  });
}

export const VOLLEYBALL = {
  away: volleyTeam({
    key: "herons",
    school: "Redfield",
    mascot: "Herons",
    color: "#5b2a86",
    coach: "Coach Lorna Aguilar-Benn",
    storylines: ["Laurent is 12 kills from 1,000 career", "Herons have won 14 straight sets"],
    seed: 5,
    firstLast: 10,
    jerseys: ["3", "8", "12", "15", "9", "21", "2", "1", "4", "6", "11", "14", "17", "19"],
    record: [24, 3],
    league: [12, 0],
    numbers: [s("Sets", "75-14"), s("K/S", "13.2"), s("DIG/S", "15.8"), s("ACE/S", "2.1"), s("BLK/S", "2.6")],
    facts: { "8": ["12 kills from 1,000 for her career"], "3": ["Two-time all-league setter"] },
  }),
  home: volleyTeam({
    key: "tide",
    school: "Oak Terrace",
    mascot: "Tide",
    color: "#0f5c8c",
    coach: null,
    storylines: [],
    seed: 17,
    firstLast: 50,
    jerseys: ["7", "10", "13", "18", "5", "22", "4", "2", "3", "9", "11", "16", "20", "24"],
    record: [19, 7],
    league: [9, 3],
    numbers: [s("Sets", "62-31"), s("K/S", "11.9"), s("DIG/S", "14.1"), s("ACE/S", "1.7"), s("BLK/S", "2.2")],
    facts: { "13": ["Leads the league in blocks"] },
  }),
  today: "11/7",
  open: [
    { team: "herons", jersey: "8", newest: false },
    { team: "tide", jersey: "13", newest: true },
  ] satisfies OpenTile[],
};

// ---------------------------------------------------------------------------
// Baseball: the batting order with positions, then the pitchers, then the
// bench (a lineup card and a broadcast scorebook).
// ---------------------------------------------------------------------------

function baseballTeam(o: {
  key: string;
  school: string;
  mascot: string;
  color: string;
  coach: string | null;
  storylines: string[];
  seed: number;
  firstLast: number;
  order: [string, string][];
  pitchers: string[];
  bench: [string, string][];
  record: [number, number];
  league: [number, number];
  numbers: Stat[];
  facts: Record<string, string[]>;
}): BoardTeam {
  const r = seeded(o.seed);
  const avg = () => `.${String(n(r, 205, 445)).padStart(3, "0")}`;
  const hitter = (jersey: string, pos: string, starter: boolean): Spec => ({
    jersey,
    pos,
    starter,
    lead: [s("AVG", avg()), s("HR", n(r, 0, 9)), s("RBI", n(r, 3, 34))],
    more: [s("OBP", `.${n(r, 300, 520)}`), s("SB", n(r, 0, 14))],
    facts: o.facts[jersey],
  });
  const pitcher = (jersey: string, i: number): Spec => ({
    jersey,
    pos: i === 0 ? "SP" : "RP",
    starter: i === 0,
    lead: [
      s("W-L", `${n(r, 1, 7)}-${n(r, 0, 3)}`),
      s("ERA", (0.9 + r() * 3.6).toFixed(2)),
      s("IP", i === 0 ? n(r, 40, 62) : n(r, 8, 30)),
      s("K", i === 0 ? n(r, 48, 85) : n(r, 9, 34)),
    ],
    more: [s("BB", n(r, 4, 22)), s("WHIP", (0.8 + r() * 0.7).toFixed(2))],
    facts: o.facts[jersey],
  });
  const specs = [
    ...o.order.map(([j, p]) => hitter(j, p, true)),
    ...o.pitchers.map(pitcher).filter((p) => !o.order.some(([j]) => j === p.jersey)),
    ...o.bench.map(([j, p]) => hitter(j, p, false)),
  ];
  // A starting pitcher who also bats keeps one entry, with both lines.
  for (const [j] of o.order) {
    const i = o.pitchers.indexOf(j);
    if (i >= 0) {
      const p = specs.find((x) => x.jersey === j)!;
      p.pos = `${p.pos}/${i === 0 ? "SP" : "RP"}`;
      p.more = pitcher(j, i).lead;
    }
  }
  return buildTeam({
    ...o,
    today: "4/17",
    players: specs,
    slots: [
      ...o.order.map(([jersey], i) => ({ unit: "lineup", group: "order", label: `${i + 1}`, jersey, starter: true })),
      ...o.pitchers.map((jersey, i) => ({ unit: "lineup", group: "pitchers", label: i === 0 ? "SP" : "RP", jersey, starter: i === 0 })),
      ...o.bench.map(([jersey, pos]) => ({ unit: "lineup", group: "bench", label: pos, jersey, starter: false })),
    ],
    scores: (rr) => [n(rr, 0, 11), n(rr, 0, 9)],
  });
}

export const BASEBALL = {
  away: baseballTeam({
    key: "pilots",
    school: "Westbrook",
    mascot: "Pilots",
    color: "#14213d",
    coach: "Coach Davis Okerlund",
    storylines: ["Whitaker is hitting .512 in league play", "Pilots have won 8 of their last 9"],
    seed: 3,
    firstLast: 20,
    order: [
      ["2", "CF"],
      ["14", "SS"],
      ["24", "1B"],
      ["8", "C"],
      ["31", "LF"],
      ["5", "3B"],
      ["17", "RF"],
      ["9", "2B"],
      ["21", "P"],
    ],
    pitchers: ["21", "33", "18", "27", "11"],
    bench: [
      ["4", "UT"],
      ["12", "OF"],
      ["16", "C"],
      ["22", "IF"],
      ["30", "OF"],
    ],
    record: [15, 4],
    league: [8, 1],
    numbers: [s("Runs/G", "7.4"), s("Allowed", "3.1"), s("AVG", ".318"), s("ERA", "2.41"), s("HR", "19")],
    facts: { "14": ["Hitting .512 in league play"], "21": ["Threw a no-hitter vs Granite Hills"] },
  }),
  home: baseballTeam({
    key: "mustangs",
    school: "Stonegate",
    mascot: "Mustangs",
    color: "#c75000",
    coach: "Coach Benita Rourke",
    storylines: ["Stonegate leads the league in steals"],
    seed: 19,
    firstLast: 60,
    order: [
      ["1", "SS"],
      ["7", "CF"],
      ["23", "C"],
      ["19", "1B"],
      ["10", "DH"],
      ["3", "2B"],
      ["26", "LF"],
      ["6", "3B"],
      ["15", "RF"],
    ],
    pitchers: ["28", "13", "20", "34", "25"],
    bench: [
      ["2", "IF"],
      ["11", "OF"],
      ["18", "C"],
      ["29", "UT"],
    ],
    record: [13, 6],
    league: [6, 3],
    numbers: [s("Runs/G", "6.1"), s("Allowed", "4.0"), s("AVG", ".291"), s("ERA", "3.18"), s("SB", "54")],
    facts: { "1": ["26 steals, a school record"] },
  }),
  today: "4/17",
  open: [
    { team: "pilots", jersey: "14", newest: false },
    { team: "mustangs", jersey: "28", newest: true },
  ] satisfies OpenTile[],
};

// ---------------------------------------------------------------------------
// Ice hockey: forward lines (LW C RW), defense pairs and goalies, the line
// chart filled in at the rink.
// ---------------------------------------------------------------------------

function hockeyTeam(o: {
  key: string;
  school: string;
  mascot: string;
  color: string;
  coach: string | null;
  storylines: string[];
  seed: number;
  firstLast: number;
  lines: string[][];
  pairs: string[][];
  goalies: string[];
  record: [number, number];
  league: [number, number];
  numbers: Stat[];
  facts: Record<string, string[]>;
}): BoardTeam {
  const r = seeded(o.seed);
  const skater = (jersey: string, pos: string, top: boolean): Spec => {
    const g = n(r, top ? 6 : 0, top ? 24 : 9);
    const a = n(r, top ? 8 : 1, top ? 28 : 12);
    return {
      jersey,
      pos,
      starter: top,
      lead: [s("G", g), s("A", a), s("PTS", g + a)],
      more: [s("+/-", `${r() > 0.3 ? "+" : "-"}${n(r, 0, 14)}`), s("PIM", n(r, 2, 30))],
      facts: o.facts[jersey],
    };
  };
  const goalie = (jersey: string, i: number): Spec => ({
    jersey,
    pos: "G",
    starter: i === 0,
    lead: [s("GAA", (1.6 + r() * 1.6).toFixed(2)), s("SV%", `.${n(r, 885, 938)}`), s("W-L", `${n(r, 3, 15)}-${n(r, 1, 6)}`)],
    more: [s("SO", n(r, 0, 4))],
    facts: o.facts[jersey],
  });
  const specs = [
    ...o.lines.flatMap((line, li) => line.map((j, i) => skater(j, ["LW", "C", "RW"][i], li < 2))),
    ...o.pairs.flatMap((pair, pi) => pair.map((j) => skater(j, "D", pi < 2))),
    ...o.goalies.map(goalie),
  ];
  return buildTeam({
    ...o,
    today: "12/12",
    players: specs,
    slots: [
      ...o.lines.flatMap((line, li) =>
        line.map((jersey, i) => ({ unit: "forwards", group: `L${li + 1}`, label: ["LW", "C", "RW"][i], jersey, starter: li === 0 })),
      ),
      ...o.pairs.flatMap((pair, pi) => pair.map((jersey) => ({ unit: "defense", group: `D${pi + 1}`, label: "D", jersey, starter: pi === 0 }))),
      ...o.goalies.map((jersey, i) => ({ unit: "goalies", group: "G", label: i === 0 ? "G1" : "G2", jersey, starter: i === 0 })),
    ],
    scores: (rr) => [n(rr, 1, 7), n(rr, 0, 5)],
  });
}

export const HOCKEY = {
  away: hockeyTeam({
    key: "huskies",
    school: "Granite Hills",
    mascot: "Huskies",
    color: "#1f3a93",
    coach: "Coach Tomas Bergqvist",
    storylines: ["Galloway has a point in 11 straight", "Huskies are 9 for 22 on the power play"],
    seed: 8,
    firstLast: 30,
    lines: [
      ["19", "9", "27"],
      ["14", "21", "11"],
      ["17", "8", "23"],
      ["26", "15", "12"],
    ],
    pairs: [
      ["4", "44"],
      ["6", "2"],
      ["3", "5"],
    ],
    goalies: ["31", "35"],
    record: [12, 3],
    league: [7, 1],
    numbers: [s("GF/G", "4.2"), s("GA/G", "1.9"), s("PP%", "24.1"), s("PK%", "86.0"), s("Shots", "34.5")],
    facts: { "9": ["A point in 11 straight games"], "31": ["Two shutouts this month"] },
  }),
  home: hockeyTeam({
    key: "blades",
    school: "Fairhaven",
    mascot: "Blades",
    color: "#7a0019",
    coach: "Coach Ruth Delacorte",
    storylines: ["Blades have not lost at home since January"],
    seed: 23,
    firstLast: 70,
    lines: [
      ["10", "16", "22"],
      ["7", "13", "18"],
      ["20", "24", "28"],
      ["9", "11", "25"],
    ],
    pairs: [
      ["2", "5"],
      ["4", "8"],
      ["6", "3"],
    ],
    goalies: ["1", "30"],
    record: [10, 4],
    league: [6, 2],
    numbers: [s("GF/G", "3.6"), s("GA/G", "2.3"), s("PP%", "19.8"), s("PK%", "82.5"), s("Shots", "31.2")],
    facts: { "16": ["Leads the league with 22 goals"] },
  }),
  today: "12/12",
  open: [
    { team: "huskies", jersey: "9", newest: false },
    { team: "blades", jersey: "1", newest: true },
  ] satisfies OpenTile[],
};
