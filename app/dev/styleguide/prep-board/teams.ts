// Made-up teams for the prep board mockups (Dec 22). No real players: names and
// numbers are invented, and the stats come from a fixed formula, so a
// screenshot is the same every time.

export type Sport = "basketball" | "baseball" | "football" | "volleyball" | "hockey";
export const SPORTS: Sport[] = ["basketball", "baseball", "football", "volleyball", "hockey"];

export type Story = { headline: string; support: string };
export type RailStory = Story & { side: "away" | "home" | "both"; player?: string };
export type StatRow = { name: string; cells: (string | null)[] };
export type Player = {
  id: string;
  /** The same person drawn in a second section has the same `person`. */
  person: string;
  no: string;
  first: string;
  last: string;
  detail: string;
  say?: string;
  labels: string[];
  stats: string[];
  recent?: { label: string; text: string };
  stories: Story[];
  cols: string[];
  table: StatRow[];
  notes: string[];
  /** The same person's other job (a receiver who also plays corner). */
  also?: Player;
};
export type Section = { key: string; name: string; labels: string[]; recent: string; ordered?: boolean; first?: boolean; players: Player[] };
export type Info = { title: string; rows: [string, string][] };
export type Team = {
  side: "away" | "home";
  school: string;
  mascot: string;
  color: string;
  record: string;
  league: string;
  line: string;
  sections: Section[];
  /** Offensive linemen: off the resting board, shown while one is open. */
  linemen?: Section;
  info: Info[];
};
export type Game = { away: Team; home: Team; stories: RailStory[]; matchup: [string, string, string][] };

type Kind = "bb" | "bat" | "pit" | "qb" | "rb" | "wr" | "front" | "db" | "k" | "p" | "ol" | "vb" | "lib" | "sk" | "g";

function random(seed: string) {
  let h = 2166136261;
  for (const c of seed) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return (low: number, high: number) => {
    h = Math.imul(h ^ (h >>> 15), 2246822507) + 0x6d2b79f5;
    return low + ((((h ^ (h >>> 13)) >>> 0) % 10007) / 10007) * (high - low);
  };
}
const one = (n: number) => n.toFixed(1);
const int = (n: number) => String(Math.round(n));
const avg = (n: number) => n.toFixed(3).replace(/^0/, "");

type Line = Pick<Player, "labels" | "stats" | "recent" | "cols" | "table">;

/** A stat line for one player. `t` runs from 0 (the team's best) to 1. */
function line(kind: Kind, seed: string, t: number): Line {
  const r = random(seed);
  const best = 1 - t;
  const row = (name: string, ...cells: (string | null)[]): StatRow => ({ name, cells });
  if (kind === "bb") {
    const [p, b, a, s, k] = [2 + best * 16 + r(0, 2), 1.4 + best * 4 + r(0, 3), 0.5 + best * 2.5 + r(0, 2), r(0.2, 2), r(0.1, 1.3)];
    const [fg, tp, ft] = [r(38, 54), r(26, 40), r(62, 86)];
    const hot = r(0.8, 1.25);
    const g = 17;
    const five = [p * hot, b * r(0.85, 1.2), a * r(0.8, 1.2), s * r(0.7, 1.3), k * r(0.7, 1.3)];
    return {
      labels: ["PPG", "RPG", "APG"],
      stats: [one(p), one(b), one(a)],
      recent: { label: "L5", text: five.slice(0, 3).map(one).join(" · ") },
      cols: ["PTS", "REB", "AST", "STL", "BLK", "FG%", "3P%", "FT%"],
      table: [
        row("Season", one(p), one(b), one(a), one(s), one(k), one(fg), one(tp), one(ft)),
        row("Last 5", ...five.map(one), one(fg + r(-5, 5)), one(tp + r(-6, 6)), one(ft + r(-6, 6))),
        row("Last game", int(p * r(0.7, 1.4)), int(b * r(0.7, 1.4)), int(a), int(s), int(k), null, null, null),
        row("Totals", int(p * g), int(b * g), int(a * g), int(s * g), int(k * g), null, null, null),
      ],
    };
  }
  if (kind === "bat") {
    const ab = Math.round(30 + best * 45 + r(0, 8));
    const h = Math.round(ab * (0.23 + best * 0.12 + r(0, 0.05)));
    const [hr, rbi, runs, sb] = [Math.round(best * r(0, 8)), Math.round(4 + best * r(8, 30)), Math.round(5 + best * r(6, 24)), Math.round(r(0, 13))];
    const h7 = Math.round(r(3, 12));
    const obp = h / ab + r(0.05, 0.11);
    const rbi7 = Math.min(rbi, Math.round(r(1, 7)));
    return {
      labels: ["AVG", "HR", "RBI"],
      stats: [avg(h / ab), String(hr), String(rbi)],
      recent: { label: "L7", text: `${avg(h7 / 24)} · ${rbi7} RBI` },
      cols: ["AB", "H", "HR", "RBI", "R", "SB", "AVG", "OBP"],
      table: [
        row("Season", String(ab), String(h), String(hr), String(rbi), String(runs), String(sb), avg(h / ab), avg(obp)),
        row("Last 7", "24", String(h7), String(Math.min(hr, 1)), String(rbi7), int(r(2, 7)), String(Math.min(sb, 2)), avg(h7 / 24), avg(h7 / 24 + 0.06)),
        row("Last game", "4", int(r(0, 3)), "0", int(r(0, 2)), int(r(0, 2)), "0", null, null),
      ],
    };
  }
  if (kind === "pit") {
    const ip = Math.round(12 + best * 38 + r(0, 6));
    const [era, k, bb, w, l, whip] = [
      1.3 + t * 2.4 + r(0, 0.7),
      Math.round(ip * r(0.8, 1.35)),
      Math.round(ip * r(0.2, 0.4)),
      Math.round(1 + best * 6),
      Math.round(r(0, 2)),
      r(0.88, 1.4),
    ];
    const last = `${int(3 + best * 3)} IP, ${int(ip * 0.14 + 2)} K`;
    return {
      labels: ["ERA", "IP", "K"],
      stats: [era.toFixed(2), `${ip}.0`, String(k)],
      recent: { label: "Last", text: last },
      cols: ["W-L", "ERA", "IP", "H", "BB", "K", "WHIP"],
      table: [
        row("Season", `${w}-${l}`, era.toFixed(2), `${ip}.0`, int(ip * 0.72), String(bb), String(k), whip.toFixed(2)),
        row("Last game", null, null, `${int(3 + best * 3)}.0`, int(r(2, 5)), int(r(0, 3)), int(ip * 0.14 + 2), null),
      ],
    };
  }
  if (kind === "qb") {
    const [att, yds, td, it] = [Math.round(r(210, 270)), Math.round(r(2100, 2500)), Math.round(r(19, 27)), Math.round(r(4, 9))];
    const cmp = Math.round(att * r(0.6, 0.71));
    const y3 = Math.round(yds * 0.31);
    return {
      labels: ["C-A", "YDS", "TD"],
      stats: [`${cmp}-${att}`, String(yds), String(td)],
      recent: { label: "L3", text: `${int(y3 / 3)} yds/g` },
      cols: ["C-A", "YDS", "TD", "INT", "RUSH", "RTG"],
      table: [
        row("Season", `${cmp}-${att}`, String(yds), String(td), String(it), int(r(120, 410)), one(r(104, 122))),
        row("Last 3", `${int(cmp * 0.3)}-${int(att * 0.3)}`, String(y3), int(td * 0.3), "1", int(r(40, 120)), one(r(100, 130))),
        row("Last game", "17-26", int(y3 / 3 + r(-30, 30)), "2", "0", int(r(8, 50)), null),
      ],
    };
  }
  if (kind === "rb" || kind === "wr") {
    const rush = kind === "rb";
    const n = Math.round(rush ? 40 + best * 120 : 12 + best * 38);
    const yds = Math.round(n * (rush ? r(5, 7.8) : r(12, 16.5)));
    const td = Math.round(1 + best * r(6, 13));
    const [n3, y3] = [Math.round(n * 0.31), Math.round(yds * r(0.26, 0.36))];
    return {
      labels: [rush ? "CAR" : "REC", "YDS", "TD"],
      stats: [String(n), String(yds), String(td)],
      recent: { label: "L3", text: `${int(y3 / 3)} yds/g` },
      cols: [rush ? "CAR" : "REC", "YDS", "AVG", "TD", "LONG"],
      table: [
        row("Season", String(n), String(yds), one(yds / n), String(td), int(r(38, 81))),
        row("Last 3", String(n3), String(y3), one(y3 / n3), int(td * 0.3), int(r(18, 38))),
        row("Last game", int(n3 / 3), int(y3 / 3), one(y3 / n3), int(r(0, 2)), int(r(10, 18))),
      ],
    };
  }
  if (kind === "front" || kind === "db") {
    const front = kind === "front";
    const tkl = Math.round(28 + best * 48 + r(0, 10));
    const [tfl, sck, itc, pbu, ff] = [
      Math.round(3 + best * 10),
      (Math.round(best * r(4, 15)) / 2) as number,
      Math.round(r(0, 5)),
      Math.round(r(2, 11)),
      Math.round(r(0, 3)),
    ];
    const cells = front ? [String(tkl), String(tfl), one(sck)] : [String(tkl), String(itc), String(pbu)];
    return {
      labels: front ? ["TKL", "TFL", "SCK"] : ["TKL", "INT", "PBU"],
      stats: cells,
      recent: { label: "L3", text: `${one((tkl / 10) * r(0.8, 1.25))} tkl/g` },
      cols: [...(front ? ["TKL", "TFL", "SCK"] : ["TKL", "INT", "PBU"]), "FF"],
      table: [
        row("Season", ...cells, String(ff)),
        row("Last 3", int(tkl * 0.3), int((front ? tfl : itc) * 0.3), front ? one(Math.round(sck * 0.6) / 2) : int(pbu * 0.3), "0"),
        row("Last game", int(tkl * 0.1), "1", front ? "0.5" : "0", "0"),
      ],
    };
  }
  if (kind === "k" || kind === "p") {
    const kicks = kind === "k";
    const made = Math.round(r(7, 12));
    const pat = Math.round(r(34, 43));
    return {
      labels: kicks ? ["FG", "LNG", "PTS"] : ["AVG", "LNG", "IN20"],
      stats: kicks ? [`${made}-${made + Math.round(r(1, 4))}`, int(r(41, 50)), String(made * 3 + pat)] : [one(r(37, 42)), int(r(54, 63)), int(r(8, 15))],
      recent: { label: "", text: kicks ? `${pat} of ${pat + 2} PAT` : `${int(r(28, 38))} punts` },
      cols: kicks ? ["FG", "LONG", "PAT", "PTS"] : ["PUNTS", "AVG", "LONG", "IN20"],
      table: [kicks ? row("Season", `${made}-${made + 2}`, "47", `${pat}-${pat + 2}`, String(made * 3 + pat)) : row("Season", "33", "39.4", "59", "12")],
    };
  }
  if (kind === "ol") return { labels: [], stats: [], cols: [], table: [] };
  if (kind === "vb" || kind === "lib") {
    const lib = kind === "lib";
    const [k, d, b, a, rcv, dig] = [0.4 + best * 3.6 + r(0, 0.4), r(0.8, 3.1), r(0.1, 1.2), r(0.1, 0.6), r(3.8, 6.4), r(3.9, 5.4)];
    const season = lib ? [dig, rcv, a] : [k, d, b];
    const five = season.map((n) => n * r(0.85, 1.2));
    return {
      labels: lib ? ["DIG", "RCV", "ACE"] : ["K", "DIG", "BLK"],
      stats: season.map(one),
      recent: { label: "L5", text: five.map(one).join(" · ") },
      cols: lib ? ["DIG", "RCV", "ACE", "AST"] : ["K", "DIG", "BLK", "ACE", "HIT%"],
      table: [
        row("Season", ...season.map(one), lib ? one(r(0.4, 1)) : one(a), ...(lib ? [] : [avg(r(0.18, 0.36))])),
        row("Last 5", ...five.map(one), one(a), ...(lib ? [] : [avg(r(0.16, 0.4))])),
        row("Last game", ...season.map((n) => int(n * 3.6)), "1", ...(lib ? [] : [avg(r(0.16, 0.4))])),
        row("Totals", ...season.map((n) => int(n * 74)), int(a * 74), ...(lib ? [] : [null])),
      ],
    };
  }
  if (kind === "sk") {
    const [g, a] = [Math.round(1 + best * 17 + r(0, 3)), Math.round(3 + best * 16 + r(0, 5))];
    const [g5, a5] = [Math.min(g, Math.round(best * r(1, 5))), Math.min(a, Math.round(1 + best * r(1, 6)))];
    return {
      labels: ["G", "A", "PTS"],
      stats: [String(g), String(a), String(g + a)],
      recent: { label: "L5", text: `${g5} G · ${a5} A` },
      cols: ["G", "A", "PTS", "+/-", "SOG", "PIM"],
      table: [
        row("Season", String(g), String(a), String(g + a), `+${int(2 + best * 14)}`, int(g * 4.4 + 12), int(r(2, 24))),
        row("Last 5", String(g5), String(a5), String(g5 + a5), `+${int(r(0, 5))}`, int(g5 * 4 + 6), int(r(0, 6))),
        row("Last game", "1", "1", "2", "+1", int(r(2, 5)), "0"),
      ],
    };
  }
  const [gaa, sv, w] = [1.7 + t * 1.2 + r(0, 0.3), 0.934 - t * 0.03 - r(0, 0.008), Math.round(3 + best * 11)];
  return {
    labels: ["GAA", "SV%", "W"],
    stats: [gaa.toFixed(2), avg(sv), String(w)],
    recent: { label: "L5", text: `${avg(sv - r(-0.01, 0.01))} SV%` },
    cols: ["W-L-T", "GAA", "SV%", "SO", "SAVES"],
    table: [
      row("Season", `${w}-${int(t * 2 + 2)}-1`, gaa.toFixed(2), avg(sv), int(best * 3), int(w * 26)),
      row("Last 5", "4-1-0", (gaa + 0.1).toFixed(2), avg(sv - 0.004), "1", "124"),
      row("Last game", null, "2.00", ".926", null, "25"),
    ],
  };
}

type Extra = { stories?: Story[]; notes?: string[] };

/** "3|Marcus|Bell|G|Sr." with the pronunciation as an optional sixth part. */
function squad(team: string, key: string, kind: Kind | Kind[], roster: string[], extra: Record<string, Extra>, from = 0): Player[] {
  return roster.map((entry, i) => {
    const [no, first, last, pos, year, say] = entry.split("|");
    const k = Array.isArray(kind) ? kind[i] : kind;
    const person = `${team}-${no}`;
    return {
      id: `${person}-${key}`,
      person,
      no,
      first,
      last,
      detail: [pos, year].filter(Boolean).join(" · "),
      say,
      stories: extra[no]?.stories ?? [],
      notes: extra[no]?.notes ?? [],
      ...line(k, `${team}${no}${key}`, from + (1 - from) * (roster.length > 1 ? i / (roster.length - 1) : 0)),
    };
  });
}

const s = (headline: string, support: string): Story => ({ headline, support });

function basketball(): Game {
  const W: Record<string, Extra> = {
    "3": { stories: [s("Bell needs 41 for 5th in school scoring", "He's averaging 21.0 over the last 5")], notes: ["Committed to a D2 school in October"] },
    "11": { stories: [s("Okafor has 8 straight double-doubles", "Longest streak in the league this season")] },
    "5": { stories: [s("Reyes leads the team with 42 threes", "Made 6 against Hilltop on Dec 5")] },
  };
  const C: Record<string, Extra> = {
    "2": { stories: [s("Price has 30 or more in 3 home games", "Averages 24.6 at home, 17.8 on the road")] },
    "13": {
      stories: [s("Nwosu is one rebound short of 500", "Would be the third Cougar to get there")],
      notes: ["First Central player to sign D2 since 2019"],
    },
  };
  return {
    away: {
      side: "away",
      school: "Westview",
      mascot: "Wolves",
      color: "#1b6e3a",
      record: "14-3",
      league: "5-1 league",
      line: "66.8 PPG · 52.9 allowed · W7",
      sections: [
        {
          key: "start",
          name: "Starters",
          labels: ["PPG", "RPG", "APG"],
          recent: "Last 5",
          first: true,
          players: squad(
            "w",
            "start",
            "bb",
            ["3|Marcus|Bell|G|Sr.", "11|DeShawn|Okafor|F|Sr.|oh-KAH-for", "5|Tyler|Reyes|G|Jr.|RAY-ess", "34|Elijah|Watts|C|Sr.", "22|Jordan|Kim|G|So."],
            W,
          ),
        },
        {
          key: "bench",
          name: "Bench",
          labels: ["PPG", "RPG", "APG"],
          recent: "Last 5",
          players: squad(
            "w",
            "bench",
            "bb",
            [
              "1|Noah|Fischer|G|Jr.",
              "15|Andre|Mbeki|F|So.|em-BEH-kee",
              "20|Cole|Hansen|F|Jr.",
              "24|Isaiah|Grant|G|Fr.",
              "44|Luke|Dvorak|C|Jr.|duh-VOR-ak",
              "12|Owen|Castellano|G|So.|kas-tell-AH-no",
            ],
            W,
          ).map((p, i) => lower(p, i)),
        },
      ],
      info: [
        {
          title: "Team stats",
          rows: [
            ["Points", "66.8"],
            ["Allowed", "52.9"],
            ["FG%", "46.1"],
            ["3P%", "35.2"],
            ["Rebounds", "34.1"],
          ],
        },
        {
          title: "Last 5",
          rows: [
            ["Hilltop", "W 61-58"],
            ["Mesa", "W 70-49"],
            ["Bonita", "W 66-51"],
            ["Granite", "W 72-60"],
            ["Valley", "W 65-44"],
          ],
        },
        {
          title: "Leaders",
          rows: [
            ["Points", "Bell"],
            ["Rebounds", "Okafor"],
            ["Assists", "Bell"],
            ["Steals", "Kim"],
          ],
        },
      ],
    },
    home: {
      side: "home",
      school: "Central",
      mascot: "Cougars",
      color: "#7d1f2e",
      record: "11-6",
      league: "5-1 league",
      line: "61.2 PPG · 50.4 allowed · W2",
      sections: [
        {
          key: "start",
          name: "Starters",
          labels: ["PPG", "RPG", "APG"],
          recent: "Last 5",
          first: true,
          players: squad(
            "c",
            "start",
            "bb",
            ["2|Jalen|Price|G|Sr.", "13|Caleb|Nwosu|F|Sr.|WOH-soo", "10|Mateo|Herrera|G|Jr.", "21|Ryan|O'Brien|F|Jr.", "32|Grant|Albrecht|C|Sr.|ALL-brekt"],
            C,
          ),
        },
        {
          key: "bench",
          name: "Bench",
          labels: ["PPG", "RPG", "APG"],
          recent: "Last 5",
          players: squad(
            "c",
            "bench",
            "bb",
            [
              "4|Devin|Shaw|G|So.",
              "12|Sam|Patel|G|Jr.",
              "23|Owen|Kowalski|F|So.|koh-WALL-skee",
              "30|Miles|Turner|F|Jr.",
              "50|Ben|Ostrowski|C|Fr.|oh-STROV-skee",
            ],
            C,
          ).map((p, i) => lower(p, i)),
        },
      ],
      info: [
        {
          title: "Team stats",
          rows: [
            ["Points", "61.2"],
            ["Allowed", "50.4"],
            ["FG%", "44.0"],
            ["3P%", "33.8"],
            ["Rebounds", "36.2"],
          ],
        },
        {
          title: "Last 5",
          rows: [
            ["Monte Vista", "W 64-50"],
            ["Valley", "L 55-58"],
            ["Granite", "W 60-47"],
            ["Bonita", "W 59-52"],
            ["Mesa", "L 48-57"],
          ],
        },
        {
          title: "Leaders",
          rows: [
            ["Points", "Price"],
            ["Rebounds", "Nwosu"],
            ["Assists", "Price"],
            ["Blocks", "Albrecht"],
          ],
        },
      ],
    },
    stories: [
      { side: "away", ...s("Westview has won 7 straight.", "Last loss was Dec 5 at Hilltop, 61-58") },
      { side: "home", ...s("Central is unbeaten at home, 8-0.", "Holding visitors to 49.1 points a game") },
      { side: "away", player: "w-3", ...W["3"].stories![0] },
      { side: "away", player: "w-11", ...W["11"].stories![0] },
      { side: "home", player: "c-2", ...C["2"].stories![0] },
      { side: "home", player: "c-13", ...C["13"].stories![0] },
      { side: "away", player: "w-5", ...W["5"].stories![0] },
      { side: "both", ...s("Both are 5-1 in league.", "The winner sits alone in first") },
    ],
    matchup: [
      ["Record", "14-3", "11-6"],
      ["League", "5-1", "5-1"],
      ["Points", "66.8", "61.2"],
      ["Allowed", "52.9", "50.4"],
      ["FG%", "46.1", "44.0"],
      ["3P%", "35.2", "33.8"],
      ["Rebounds", "34.1", "36.2"],
      ["Last 5", "5-0", "3-2"],
      ["Streak", "W7", "W2"],
      ["Head to head", "1", "0"],
    ],
  };
}

/** Bench numbers: the starter formula, scaled down. */
function lower(p: Player, i: number): Player {
  const f = 0.34 - i * 0.03;
  const cut = (v: string | null) => (v === null || Number.isNaN(Number(v)) ? v : v.includes(".") ? one(Number(v) * f + 0.2) : int(Number(v) * f));
  return {
    ...p,
    stats: p.stats.map((v) => cut(v)!),
    recent: p.recent && {
      ...p.recent,
      text: p.recent.text
        .split(" · ")
        .map((v) => cut(v))
        .join(" · "),
    },
    table: p.table.map((r) => ({ ...r, cells: r.cells.map((v, c) => (p.cols[c].endsWith("%") ? v : cut(v))) })),
  };
}

function baseball(): Game {
  const R: Record<string, Extra> = {
    "27": { stories: [s("Jackson took Castellanos deep in 2025", "The only homer Castellanos allowed all year")] },
    "5": { stories: [s("Morales has hit in 9 straight", "Batting .412 in that stretch")], notes: ["Signed his college letter in November"] },
    "17": { stories: [s("De La Cruz has 3 shutouts", "The team record for a season is 4")] },
  };
  const M: Record<string, Extra> = {
    "24": { stories: [s("Kowalczyk is 2 homers from the record", "The school mark is 10, set in 2014")] },
    "2": { stories: [s("Alvarez has an 11-game hit streak", "Longest in the league this season")] },
    "18": { stories: [s("Castellanos struck out 11 on Apr 3", "Allowed Rancho Vista 2 hits in 6 innings")] },
  };
  const bat = ["AVG", "HR", "RBI"];
  const pit = ["ERA", "IP", "K"];
  return {
    away: {
      side: "away",
      school: "Rancho Vista",
      mascot: "Rams",
      color: "#b4531a",
      record: "15-5",
      league: "9-3 league",
      line: ".302 AVG · 5.9 runs · 2.66 ERA",
      sections: [
        {
          key: "order",
          name: "Batting order",
          labels: bat,
          recent: "Last 7",
          ordered: true,
          first: true,
          players: squad(
            "r",
            "order",
            "bat",
            [
              "8|Kenji|Sato|2B|Jr.|SAH-toh",
              "5|Andrés|Morales|SS|Sr.",
              "27|Darius|Jackson|CF|Sr.",
              "19|Erik|Lindqvist|1B|Jr.|LIND-kvist",
              "3|Mason|Cruz|C|Sr.",
              "14|Chidi|Obi|LF|So.|CHEE-dee OH-bee",
              "22|Luke|Becker|3B|Jr.",
              "10|Rafael|Silva|RF|Jr.",
              "6|Tanner|Hughes|DH|Fr.",
            ],
            R,
          ),
        },
        {
          key: "bench",
          name: "Bench",
          labels: bat,
          recent: "Last 7",
          players: squad("r", "bench", "bat", ["2|Wes|Dalton|OF|So.", "16|Nico|Farrell|IF|Jr.", "33|Ty|Young|P/1B|Jr."], R, 0.8),
        },
        {
          key: "pitch",
          name: "Pitchers",
          labels: pit,
          recent: "Last outing",
          players: squad("r", "pitch", "pit", ["17|Marco|De La Cruz|LHP|Sr.", "33|Ty|Young|RHP|Jr.", "25|Jun|Park|RHP|So.", "41|Reed|Vandermeer|RHP|Jr."], R),
        },
      ],
      info: [
        {
          title: "Team stats",
          rows: [
            ["Average", ".302"],
            ["Runs a game", "5.9"],
            ["ERA", "2.66"],
            ["Stolen bases", "41"],
            ["Fielding", ".955"],
          ],
        },
        {
          title: "Last 5",
          rows: [
            ["Westlake", "W 6-2"],
            ["Mesa Verde", "L 2-4"],
            ["Hilltop", "W 9-1"],
            ["Bonita", "W 5-4"],
            ["Granite", "W 7-3"],
          ],
        },
        {
          title: "Leaders",
          rows: [
            ["Average", "Jackson"],
            ["Homers", "Jackson"],
            ["RBI", "Jackson"],
            ["Steals", "Sato"],
          ],
        },
        { title: "Head to head", rows: [["Apr 3", "L 2-4"]] },
      ],
    },
    home: {
      side: "home",
      school: "Mesa Verde",
      mascot: "Coyotes",
      color: "#125f6b",
      record: "18-6",
      league: "9-2 league",
      line: ".318 AVG · 6.8 runs · 2.41 ERA",
      sections: [
        {
          key: "order",
          name: "Batting order",
          labels: bat,
          recent: "Last 7",
          ordered: true,
          first: true,
          players: squad(
            "m",
            "order",
            "bat",
            [
              "2|Mateo|Alvarez|CF|Sr.",
              "7|Tyler|Nguyen|SS|Jr.|WIN",
              "12|Josiah|Oyelaran|C|Sr.|oh-yeh-LAR-on",
              "24|Brady|Kowalczyk|1B|Sr.|koh-WALL-chick",
              "15|Diego|Ramírez|3B|Jr.",
              "9|Cole|Whitaker|LF|Jr.",
              "33|Ethan|Brooks|DH|So.",
              "4|Isaiah|Thompson|RF|Jr.",
              "11|Lucas|Ferreira|2B|So.|feh-RAY-rah",
            ],
            M,
          ),
        },
        {
          key: "bench",
          name: "Bench",
          labels: bat,
          recent: "Last 7",
          players: squad("m", "bench", "bat", ["1|Pete|Lawson|IF|Fr.", "20|Aaron|Mills|OF|Jr.", "28|Gus|Hartley|C|So."], M, 0.8),
        },
        {
          key: "pitch",
          name: "Pitchers",
          labels: pit,
          recent: "Last outing",
          players: squad(
            "m",
            "pitch",
            "pit",
            ["18|Aiden|Castellanos|RHP|Jr.|kas-teh-YAH-nohs", "21|Noah|Park|LHP|Sr.", "30|Gavin|Reyes|RHP|Jr.", "36|Sean|Doyle|LHP|So."],
            M,
          ),
        },
      ],
      info: [
        {
          title: "Team stats",
          rows: [
            ["Average", ".318"],
            ["Runs a game", "6.8"],
            ["ERA", "2.41"],
            ["Stolen bases", "64"],
            ["Fielding", ".962"],
          ],
        },
        {
          title: "Last 5",
          rows: [
            ["Valley", "W 8-0"],
            ["Rancho Vista", "W 4-2"],
            ["Hilltop", "W 5-3"],
            ["Granite", "W 11-2"],
            ["Bonita", "W 6-1"],
          ],
        },
        {
          title: "Leaders",
          rows: [
            ["Average", "Oyelaran"],
            ["Homers", "Kowalczyk"],
            ["RBI", "Kowalczyk"],
            ["Steals", "Alvarez"],
          ],
        },
        { title: "Head to head", rows: [["Apr 3", "W 4-2"]] },
      ],
    },
    stories: [
      { side: "home", ...s("Mesa Verde has won 8 straight.", "Outscored opponents 61-14 in the streak") },
      { side: "away", ...s("Rancho Vista is 9-3 in league.", "A win pulls them within a game of first") },
      { side: "home", player: "m-24", ...M["24"].stories![0] },
      { side: "away", player: "r-27", ...R["27"].stories![0] },
      { side: "home", player: "m-18", ...M["18"].stories![0] },
      { side: "home", player: "m-2", ...M["2"].stories![0] },
      { side: "away", player: "r-5", ...R["5"].stories![0] },
      { side: "away", player: "r-17", ...R["17"].stories![0] },
    ],
    matchup: [
      ["Record", "15-5", "18-6"],
      ["League", "9-3", "9-2"],
      ["Average", ".302", ".318"],
      ["Runs a game", "5.9", "6.8"],
      ["Homers", "18", "26"],
      ["ERA", "2.66", "2.41"],
      ["Fielding", ".955", ".962"],
      ["Last 5", "4-1", "5-0"],
      ["Streak", "W3", "W8"],
      ["Head to head", "0", "1"],
    ],
  };
}

function football(): Game {
  const L: Record<string, Extra> = {
    "9": { stories: [s("Lund needs 214 yards for 3,000", "The school record is 3,102, set in 2017")], notes: ["Three-year starter, 24-6 as the starter"] },
    "15": { stories: [s("Ostrowski has 5 straight 100-yard games", "Two short of the school record")] },
    "94": { stories: [s("Ellison leads the league in sacks", "Had 3 against Bonita in Week 4")] },
  };
  const V: Record<string, Extra> = {
    "69": { stories: [s("Delgado has passed 1,000 yards twice", "First Viking to do it in back-to-back years")] },
    "4": { stories: [s("Holloway has 4 picks in 5 games", "Returned one for a score last week")] },
  };
  const def = ["TKL", "TFL", "SCK"];
  const sec = ["TKL", "INT", "PBU"];
  const make = (t: string, x: Record<string, Extra>, r: Record<string, string[]>): Section[] => [
    { key: "qb", name: "Quarterback", labels: ["C-A", "YDS", "TD"], recent: "Last 3", first: true, players: squad(t, "qb", "qb", r.qb, x) },
    { key: "rb", name: "Running backs", labels: ["CAR", "YDS", "TD"], recent: "Last 3", first: true, players: squad(t, "rb", "rb", r.rb, x) },
    { key: "wr", name: "Receivers", labels: ["REC", "YDS", "TD"], recent: "Last 3", first: true, players: squad(t, "wr", "wr", r.wr, x) },
    { key: "front", name: "Front seven", labels: def, recent: "Last 3", first: true, players: squad(t, "front", "front", r.front, x) },
    { key: "sec", name: "Secondary", labels: sec, recent: "Last 3", first: true, players: squad(t, "sec", "db", r.sec, x) },
    { key: "kick", name: "Kickers", labels: ["FG/AVG", "LNG", "PTS/IN20"], recent: "Season", first: true, players: squad(t, "kick", ["k", "p"], r.kick, x) },
  ];
  return {
    away: {
      side: "away",
      school: "Lincoln",
      mascot: "Lions",
      color: "#1f3a78",
      record: "9-1",
      league: "5-0 league",
      line: "38.4 PPG · 17.2 allowed · W6",
      sections: make("l", L, {
        qb: ["9|Wyatt|Lund|QB|Sr."],
        rb: ["15|Gavin|Ostrowski|RB|Sr.|oh-STROV-skee", "28|Quinn|Tanaka|RB|Jr.|tah-NAH-kah", "33|Nate|Hollis|FB|So."],
        wr: ["2|Rhys|Ruiz|WR|Sr.", "18|Blake|Gallagher|WR|Jr.", "14|Grant|Sorensen|WR|Jr.", "22|Isaiah|Whitfield|WR/CB|Sr."],
        front: [
          "94|Silas|Ellison|DL|Sr.",
          "70|Seth|Becker|DL|Jr.",
          "91|Omar|Haddad|DL|Sr.|hah-DAHD",
          "44|Marcus|Abernathy|LB|Sr.",
          "50|Jalen|Cruz|LB|Jr.",
          "36|Caleb|Moreau|LB|So.|mor-OH",
          "55|Dane|Pruitt|LB|Jr.",
        ],
        sec: ["22|Isaiah|Whitfield|WR/CB|Sr.", "6|Cole|Vasquez|CB|Jr.", "21|Andre|Oyelaran|S|Sr.|oh-yeh-LAR-on", "26|Drew|Lindgren|S|Jr."],
        kick: ["47|Tyler|Nakamura|K|Jr.|nah-kah-MOO-rah", "39|Jaden|Brennan|P|Sr."],
      }),
      linemen: {
        key: "line",
        name: "Linemen",
        labels: [],
        recent: "",
        players: squad("l", "line", "ol", ["72|Beau|Kaczmarek|LT|Sr.|kaz-MAR-ek"], { "72": { notes: ["6-5, 290. Three-year starter at left tackle"] } }),
      },
      info: [
        {
          title: "Team stats",
          rows: [
            ["Points", "38.4"],
            ["Allowed", "17.2"],
            ["Rush yds", "161"],
            ["Pass yds", "242"],
            ["Turnovers", "+9"],
          ],
        },
        {
          title: "Last 5",
          rows: [
            ["Hilltop", "W 42-14"],
            ["Mesa", "W 35-20"],
            ["Granite", "W 49-7"],
            ["Bonita", "W 28-24"],
            ["Valley", "W 31-10"],
          ],
        },
        {
          title: "Leaders",
          rows: [
            ["Rush", "Ostrowski"],
            ["Catches", "Ruiz"],
            ["Tackles", "Ellison"],
          ],
        },
      ],
    },
    home: {
      side: "home",
      school: "Valley",
      mascot: "Vikings",
      color: "#a02828",
      record: "8-2",
      league: "5-0 league",
      line: "31.0 PPG · 14.6 allowed · W3",
      sections: make("v", V, {
        qb: ["7|Ben|Brandt|QB|Jr."],
        rb: ["69|Eli|Delgado|RB|Sr.", "32|Reid|Quintero|RB|Jr.|keen-TEH-roh"],
        wr: ["1|Mateo|Marsh|WR|Sr.", "20|Bryce|Prescott|WR|Jr.", "11|Jonah|Achebe|WR|So.|ah-CHAY-bay", "85|Mason|Okonkwo|TE|Sr.|oh-KON-kwoh"],
        front: [
          "81|Miles|Fairbanks|DL|Sr.",
          "90|Owen|Harlan|DL|Jr.",
          "58|Theo|Novak|LB|Sr.",
          "15|Devin|Castillo|LB|Jr.",
          "57|Zion|Iwu|LB|So.|EE-woo",
          "99|Trent|Mercer|DL|Jr.",
          "52|Joel|Baptiste|LB|Sr.|bap-TEEST",
        ],
        sec: ["4|Tre|Holloway|CB|Jr.", "24|Logan|Sato|CB|Sr.|SAH-toh", "8|Ryan|Petrakis|S|Jr.|peh-TRAH-kis", "31|Noah|Adeyemi|S|Sr.|ah-deh-YEH-mee"],
        kick: ["29|Diego|Ferreira|K|Sr.|feh-RAY-rah", "13|Ethan|Dvorak|P|Jr.|duh-VOR-ak"],
      }),
      info: [
        {
          title: "Team stats",
          rows: [
            ["Points", "31.0"],
            ["Allowed", "14.6"],
            ["Rush yds", "188"],
            ["Pass yds", "176"],
            ["Turnovers", "+6"],
          ],
        },
        {
          title: "Last 5",
          rows: [
            ["Mesa", "W 24-13"],
            ["Bonita", "W 38-10"],
            ["Hilltop", "W 27-21"],
            ["Granite", "L 14-17"],
            ["Central", "W 34-7"],
          ],
        },
        {
          title: "Leaders",
          rows: [
            ["Rush", "Delgado"],
            ["Catches", "Marsh"],
            ["Tackles", "Fairbanks"],
          ],
        },
      ],
    },
    stories: [
      { side: "away", ...s("Lincoln has won 6 straight.", "Only loss was by 3 at Bonita in Week 4") },
      { side: "home", ...s("Valley is unbeaten at home.", "5-0, allowing 11.2 points a game") },
      { side: "both", ...s("Both are 5-0 in league.", "The winner takes the title") },
      { side: "away", player: "l-9", ...L["9"].stories![0] },
      { side: "away", player: "l-15", ...L["15"].stories![0] },
      { side: "home", player: "v-69", ...V["69"].stories![0] },
      { side: "home", player: "v-4", ...V["4"].stories![0] },
      { side: "away", player: "l-94", ...L["94"].stories![0] },
    ],
    matchup: [
      ["Record", "9-1", "8-2"],
      ["League", "5-0", "5-0"],
      ["Points", "38.4", "31.0"],
      ["Allowed", "17.2", "14.6"],
      ["Rush yds", "161", "188"],
      ["Pass yds", "242", "176"],
      ["Turnovers", "+9", "+6"],
      ["Sacks", "22", "31"],
      ["Last 5", "5-0", "4-1"],
      ["Streak", "W6", "W3"],
    ],
  };
}

function volleyball(): Game {
  const A: Record<string, Extra> = {
    "12": { stories: [s("Lindholm needs 9 kills for 1,000", "Would be the fourth Heron to reach it")] },
    "7": { stories: [s("Osei has 6 aces in her last 3 matches", "Had 5 all of September")] },
  };
  const B: Record<string, Extra> = {
    "9": { stories: [s("Marquez had 24 kills on Sep 30", "Her season high, against Harbor Point")], notes: ["Plays club with Lindholm in the summer"] },
    "14": { stories: [s("Vanderberg leads the league in blocks", "1.4 a set, 41 on the season")] },
    "3": { stories: [s("Imai has 20 digs in 4 straight", "Tied for the longest run in school history")] },
  };
  const at = ["K", "DIG", "BLK"];
  const make = (t: string, x: Record<string, Extra>, six: string[], lib: string[], bench: string[]): Section[] => [
    { key: "six", name: "Starting six", labels: at, recent: "Last 5", ordered: true, first: true, players: squad(t, "six", "vb", six, x) },
    { key: "lib", name: "Libero", labels: ["DIG", "RCV", "ACE"], recent: "Last 5", first: true, players: squad(t, "lib", "lib", lib, x) },
    { key: "bench", name: "Bench", labels: at, recent: "Last 5", players: squad(t, "bench", "vb", bench, x).map((p, i) => lower(p, i - 6)) },
  ];
  return {
    away: {
      side: "away",
      school: "Harbor Point",
      mascot: "Herons",
      color: "#0f5f73",
      record: "19-4",
      league: "8-1 league",
      line: "12.8 kills a set · .264 · W5",
      sections: make(
        "h",
        A,
        [
          "12|Greta|Lindholm|OH|Sr.",
          "5|Maya|Brooks|MB|Jr.",
          "10|Tess|Calloway|S|Sr.",
          "7|Ama|Osei|OPP|Jr.|oh-SAY",
          "21|Dani|Ferraro|OH|So.",
          "18|Kate|Winslow|MB|Sr.",
        ],
        ["2|Lily|Nakagawa|L|Jr.|nah-kah-GAH-wah"],
        ["4|Jo|Pacheco|DS|So.", "8|Erin|Holt|S|Fr.", "15|Nora|Dietrich|OH|Jr.|DEE-trick", "16|Bea|Lawson|MB|So.", "23|Ivy|Chen|DS|Jr."],
      ),
      info: [
        {
          title: "Team stats",
          rows: [
            ["Kills a set", "12.8"],
            ["Hitting", ".264"],
            ["Digs a set", "14.9"],
            ["Blocks a set", "2.1"],
            ["Aces a set", "1.6"],
          ],
        },
        {
          title: "Last 5",
          rows: [
            ["Cedar", "W 3-0"],
            ["Ridge", "W 3-1"],
            ["Summit", "W 3-2"],
            ["Lakeside", "W 3-0"],
            ["Bonita", "W 3-1"],
          ],
        },
        {
          title: "Leaders",
          rows: [
            ["Kills", "Lindholm"],
            ["Digs", "Nakagawa"],
            ["Blocks", "Winslow"],
            ["Aces", "Osei"],
          ],
        },
        { title: "Head to head", rows: [["Sep 30", "W 3-2"]] },
      ],
    },
    home: {
      side: "home",
      school: "Summit",
      mascot: "Falcons",
      color: "#5b3a8c",
      record: "17-6",
      league: "7-2 league",
      line: "12.1 kills a set · .241 · W2",
      sections: make(
        "f",
        B,
        [
          "9|Sofia|Marquez|OH|Sr.",
          "14|Anna|Vanderberg|MB|Sr.",
          "6|Riley|Pope|S|Jr.",
          "11|Zoe|Achterberg|OPP|Jr.|AHK-ter-berg",
          "20|Hana|Kimura|OH|So.",
          "17|Claire|Dobson|MB|Jr.",
        ],
        ["3|Yuki|Imai|L|Sr.|ee-MY"],
        ["1|Paige|Romero|DS|Jr.", "8|Leah|Stern|S|So.", "13|Mia|Kowalski|OH|Fr.|koh-WALL-skee", "19|Tara|Quinn|MB|So.", "22|Elle|Bishop|OPP|Jr."],
      ),
      info: [
        {
          title: "Team stats",
          rows: [
            ["Kills a set", "12.1"],
            ["Hitting", ".241"],
            ["Digs a set", "15.6"],
            ["Blocks a set", "2.6"],
            ["Aces a set", "1.3"],
          ],
        },
        {
          title: "Last 5",
          rows: [
            ["Ridge", "W 3-1"],
            ["Lakeside", "W 3-0"],
            ["Harbor Point", "L 2-3"],
            ["Cedar", "W 3-0"],
            ["Bonita", "W 3-2"],
          ],
        },
        {
          title: "Leaders",
          rows: [
            ["Kills", "Marquez"],
            ["Digs", "Imai"],
            ["Blocks", "Vanderberg"],
            ["Aces", "Pope"],
          ],
        },
        { title: "Head to head", rows: [["Sep 30", "L 2-3"]] },
      ],
    },
    stories: [
      { side: "away", ...s("Harbor Point has won 5 straight.", "Dropped only 4 sets in that run") },
      { side: "both", ...s("The first meeting went five sets.", "Harbor Point won 15-13 on Sep 30") },
      { side: "away", player: "h-12", ...A["12"].stories![0] },
      { side: "home", player: "f-9", ...B["9"].stories![0] },
      { side: "home", player: "f-14", ...B["14"].stories![0] },
      { side: "home", player: "f-3", ...B["3"].stories![0] },
      { side: "away", player: "h-7", ...A["7"].stories![0] },
      { side: "home", ...s("Summit is 9-1 at home.", "The loss was in five to Cedar") },
    ],
    matchup: [
      ["Record", "19-4", "17-6"],
      ["League", "8-1", "7-2"],
      ["Kills a set", "12.8", "12.1"],
      ["Hitting", ".264", ".241"],
      ["Digs a set", "14.9", "15.6"],
      ["Blocks a set", "2.1", "2.6"],
      ["Aces a set", "1.6", "1.3"],
      ["Last 5", "5-0", "4-1"],
      ["Streak", "W5", "W2"],
      ["Head to head", "1", "0"],
    ],
  };
}

function hockey(): Game {
  const N: Record<string, Extra> = {
    "19": { stories: [s("Tanaka sits at 98 career points", "Would be the sixth Mariner to 100")] },
    "30": { stories: [s("Brennan has 3 shutouts", "The team record for a season is 4")] },
    "16": { stories: [s("Cruz has scored in 6 straight", "9 goals in that stretch")] },
  };
  const I: Record<string, Extra> = {
    "11": { stories: [s("Castillo had a hat trick on Dec 12", "All 3 came in the third period")], notes: ["Older brother captained the 2022 team"] },
    "4": { stories: [s("Pruitt runs a 28.6% power play", "12 of his assists came with the man up")] },
  };
  const sk = ["G", "A", "PTS"];
  const make = (t: string, x: Record<string, Extra>, l: string[][], d: string[][], g: string[]): Section[] => {
    const lines = squad(t, "line", "sk", l.flat(), x);
    const pairs = squad(t, "pair", "sk", d.flat(), x);
    return [
      ...l.map((_, i) => ({ key: `line${i + 1}`, name: `Line ${i + 1}`, labels: sk, recent: "Last 5", first: true, players: lines.slice(i * 3, i * 3 + 3) })),
      ...d.map((_, i) => ({
        key: `pair${i + 1}`,
        name: `Defense pair ${i + 1}`,
        labels: sk,
        recent: "Last 5",
        first: true,
        players: pairs.slice(i * 2, i * 2 + 2),
      })),
      { key: "goal", name: "Goalies", labels: ["GAA", "SV%", "W"], recent: "Last 5", first: true, players: squad(t, "goal", "g", g, x) },
    ];
  };
  return {
    away: {
      side: "away",
      school: "North Shore",
      mascot: "Mariners",
      color: "#125f6b",
      record: "15-3-1",
      league: "9-1 section",
      line: "4.1 goals · 1.9 allowed · W4",
      sections: make(
        "n",
        N,
        [
          ["16|Jalen|Cruz|LW|Sr.", "19|Quinn|Tanaka|C|Sr.|tah-NAH-kah", "23|Andre|Oyelaran|RW|Jr.|oh-yeh-LAR-on"],
          ["18|Ethan|Dvorak|LW|Jr.|duh-VOR-ak", "8|Blake|Gallagher|C|Sr.", "10|Silas|Ellison|RW|So."],
          ["27|Drew|Lindgren|LW|Jr.", "12|Grant|Sorensen|C|So.", "21|Mateo|Marsh|RW|Jr."],
        ],
        [
          ["5|Kai|Mbeki|LD|Sr.|em-BEH-kee", "36|Mason|Okonkwo|RD|Jr.|oh-KON-kwoh"],
          ["6|Marcus|Abernathy|LD|Jr.", "37|Diego|Ferreira|RD|Sr.|feh-RAY-rah"],
          ["20|Noah|Adeyemi|LD|So.|ah-deh-YEH-mee", "9|Logan|Sato|RD|Fr.|SAH-toh"],
        ],
        ["30|Jaden|Brennan|G|Sr.", "35|Tyler|Nakamura|G|So.|nah-kah-MOO-rah"],
      ),
      info: [
        {
          title: "Team stats",
          rows: [
            ["Goals", "4.1"],
            ["Allowed", "1.9"],
            ["Power play", "21.4%"],
            ["Kill", "88.2%"],
          ],
        },
        {
          title: "Last 5",
          rows: [
            ["Lakeville", "W 4-1"],
            ["Duluth", "W 3-2"],
            ["Edison", "W 6-0"],
            ["Eagan", "W 5-2"],
            ["Iron Range", "L 2-5"],
          ],
        },
        {
          title: "Leaders",
          rows: [
            ["Goals", "Cruz"],
            ["Assists", "Tanaka"],
            ["Points", "Cruz"],
          ],
        },
        { title: "Head to head", rows: [["Dec 12", "L 2-5"]] },
      ],
    },
    home: {
      side: "home",
      school: "Iron Range",
      mascot: "Miners",
      color: "#82561b",
      record: "14-4-2",
      league: "8-2 section",
      line: "4.4 goals · 2.3 allowed · W2",
      sections: make(
        "i",
        I,
        [
          ["17|Luke|Kowalczyk|LW|Sr.|koh-WALL-chick", "11|Devin|Castillo|C|Jr.", "26|Seth|Becker|RW|Sr."],
          ["14|Miles|Fairbanks|LW|Jr.", "40|Ryan|Petrakis|C|Sr.|peh-TRAH-kis", "71|Wyatt|Lund|RW|So."],
          ["47|Nate|Reyes|LW|So.", "15|Caleb|Moreau|C|Jr.|mor-OH", "22|Aaron|Kim|RW|Jr."],
        ],
        [
          ["4|Bryce|Pruitt|LD|Sr.", "46|Eli|Delgado|RD|Sr."],
          ["2|Rhys|Ruiz|LD|Jr.", "28|Sam|Nguyen|RD|Jr.|WIN"],
          ["55|Cole|Vasquez|LD|So.", "7|Owen|Haddad|RD|Jr.|hah-DAHD"],
        ],
        ["31|Reid|Quintero|G|Sr.|keen-TEH-roh", "1|Theo|Novak|G|Fr."],
      ),
      info: [
        {
          title: "Team stats",
          rows: [
            ["Goals", "4.4"],
            ["Allowed", "2.3"],
            ["Power play", "28.6%"],
            ["Kill", "83.9%"],
          ],
        },
        {
          title: "Last 5",
          rows: [
            ["Eagan", "W 3-1"],
            ["Edison", "W 7-2"],
            ["Duluth", "L 1-2"],
            ["Lakeville", "W 4-3"],
            ["North Shore", "W 5-2"],
          ],
        },
        {
          title: "Leaders",
          rows: [
            ["Goals", "Kowalczyk"],
            ["Assists", "Castillo"],
            ["Points", "Kowalczyk"],
          ],
        },
        { title: "Head to head", rows: [["Dec 12", "W 5-2"]] },
      ],
    },
    stories: [
      { side: "away", ...s("North Shore is 7-0-1 in its last 8.", "Allowing 1.4 goals a game in that stretch") },
      { side: "home", ...s("Iron Range is unbeaten at home.", "8-0-1 at the Iron Arena") },
      { side: "both", ...s("Rematch of the Dec 12 game.", "Iron Range won 5-2") },
      { side: "away", player: "n-19", ...N["19"].stories![0] },
      { side: "home", player: "i-11", ...I["11"].stories![0] },
      { side: "away", player: "n-16", ...N["16"].stories![0] },
      { side: "home", player: "i-4", ...I["4"].stories![0] },
      { side: "away", player: "n-30", ...N["30"].stories![0] },
    ],
    matchup: [
      ["Record", "15-3-1", "14-4-2"],
      ["Section", "9-1", "8-2"],
      ["Goals", "4.1", "4.4"],
      ["Allowed", "1.9", "2.3"],
      ["Power play", "21.4%", "28.6%"],
      ["Kill", "88.2%", "83.9%"],
      ["Shots", "34.2", "31.8"],
      ["Last 5", "4-1", "4-1"],
      ["Streak", "W4", "W2"],
      ["Head to head", "0", "1"],
    ],
  };
}

export const GAMES: Record<Sport, Game> = { basketball: basketball(), baseball: baseball(), football: football(), volleyball: volleyball(), hockey: hockey() };
/** Who is open in the "open" screenshots: one per team. */
export const OPENED: Record<Sport, string[]> = {
  basketball: ["w-11-start", "c-13-start"],
  baseball: ["r-5-order", "m-18-pitch"],
  football: ["l-9-qb", "v-4-sec"],
  volleyball: ["h-7-six", "f-3-lib"],
  hockey: ["n-19-line", "i-11-line"],
};
