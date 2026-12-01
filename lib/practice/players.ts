// =============================================================================
// The practice game's two teams: Valley Ridge at Harbor Prep. Every player is
// made up. These are the sample teams from the board designs
// (design/canvas/project/GameBoard.dc.html), copied here as plain data.
//
// Made-up data only: never put a real player or a real roster in this file.
// =============================================================================

export interface PracticePlayer {
  team: "vr" | "hp" | "mv";
  no: string;
  starter: boolean;
  first: string;
  last: string;
  /** How to say the surname, stressed syllable in caps. Empty when there is none. */
  pron: string;
  pos: string;
  grade: string;
  height: string;
  weight: string;
  /** Stat lines, already written the way they are said. */
  lines: string[];
  /** One note about the player, or "". */
  tag: string;
}

// prettier-ignore
export const PRACTICE_PLAYERS: readonly PracticePlayer[] = [
  { team: "vr", no: "74", starter: true, first: "Tyler", last: "Brandt", pron: "BRANT", pos: "LT", grade: "Sr", height: "6-3", weight: "268", lines: ["21 pancakes", "2 sacks allowed"], tag: "" },
  { team: "vr", no: "64", starter: false, first: "Luis", last: "Ortega", pron: "or-TAY-gah", pos: "OL", grade: "So", height: "6-0", weight: "240", lines: ["Listed at OL + DL"], tag: "" },
  { team: "vr", no: "66", starter: true, first: "Isaiah", last: "Monroe", pron: "mun-ROH", pos: "LG", grade: "Jr", height: "6-1", weight: "255", lines: ["14 pancakes"], tag: "" },
  { team: "vr", no: "58", starter: false, first: "Ben", last: "Hollis", pron: "HOL-iss", pos: "OL", grade: "So", height: "5-11", weight: "230", lines: ["Listed at OL"], tag: "" },
  { team: "vr", no: "55", starter: true, first: "Aaron", last: "Kowalski", pron: "koh-WALL-skee", pos: "C", grade: "Sr", height: "6-0", weight: "250", lines: ["Snapped all 10 games", "11 pancakes"], tag: "" },
  { team: "vr", no: "52", starter: false, first: "Jae", last: "Park", pron: "PARK", pos: "LS", grade: "Jr", height: "5-10", weight: "225", lines: ["Long snapper"], tag: "" },
  { team: "vr", no: "62", starter: true, first: "Dominic", last: "Ferraro", pron: "fuh-RAR-oh", pos: "RG", grade: "Sr", height: "6-2", weight: "262", lines: ["17 pancakes"], tag: "" },
  { team: "vr", no: "68", starter: false, first: "Kyle", last: "Draper", pron: "DRAY-per", pos: "OL", grade: "Jr", height: "6-0", weight: "238", lines: ["Listed at OL + DL"], tag: "" },
  { team: "vr", no: "77", starter: true, first: "Malik", last: "Ogunleye", pron: "oh-goon-LAY-yay", pos: "RT", grade: "Sr", height: "6-4", weight: "285", lines: ["23 pancakes", "All-league 2025"], tag: "Line allowed 9 sacks in 10 games" },
  { team: "vr", no: "71", starter: false, first: "Evan", last: "Short", pron: "", pos: "OL", grade: "So", height: "6-1", weight: "245", lines: ["Listed at OL"], tag: "" },
  { team: "vr", no: "88", starter: true, first: "Hunter", last: "Reece", pron: "REES", pos: "TE", grade: "Sr", height: "6-4", weight: "225", lines: ["17 rec, 204 yds, 3 TD", "12.0 avg · Lng 38"], tag: "Third-down target" },
  { team: "vr", no: "89", starter: false, first: "Sam", last: "Okafor", pron: "oh-KAH-for", pos: "TE", grade: "So", height: "6-2", weight: "220", lines: ["Listed at TE + DE"], tag: "" },
  { team: "vr", no: "85", starter: true, first: "Drew", last: "Lindell", pron: "lin-DELL", pos: "TE", grade: "Jr", height: "6-2", weight: "210", lines: ["6 rec, 61 yds", "Blocking TE"], tag: "" },
  { team: "vr", no: "22", starter: true, first: "Marco", last: "Castellano", pron: "kass-teh-YAH-no", pos: "RB", grade: "Sr", height: "5-10", weight: "185", lines: ["146 car, 943 yds, 11 TD", "6.5 avg · Lng 64 · 4x 100-yd", "182 yds vs Pinecrest 10/3", "Rec: 12-118, 1 TD"], tag: "57 yds from 1,000" },
  { team: "vr", no: "30", starter: false, first: "Devin", last: "Ashby", pron: "ASH-bee", pos: "RB", grade: "Jr", height: "5-9", weight: "178", lines: ["48 car, 251 yds, 3 TD", "5.2 avg · Lng 31"], tag: "" },
  { team: "vr", no: "33", starter: false, first: "Tunde", last: "Osei", pron: "oh-SAY", pos: "FB", grade: "Sr", height: "6-0", weight: "215", lines: ["11 car, 38 yds, 2 TD", "Goal-line back"], tag: "" },
  { team: "vr", no: "7", starter: true, first: "Theo", last: "Whitford", pron: "WIT-ferd", pos: "QB", grade: "Sr", height: "6-2", weight: "190", lines: ["142-221, 1,884 yds", "19 TD · 4 INT · 112.6 rate", "Rush: 41-166, 3 TD", "TD pass in 9 straight games"], tag: "TD pass in 9 straight" },
  { team: "vr", no: "12", starter: false, first: "Owen", last: "Bracco", pron: "BRAH-koh", pos: "QB", grade: "So", height: "6-0", weight: "170", lines: ["9-15, 96 yds, 1 TD", "3 GP"], tag: "" },
  { team: "vr", no: "3", starter: true, first: "Nico", last: "Abara", pron: "ah-BAR-ah", pos: "WR", grade: "So", height: "5-9", weight: "160", lines: ["23 rec, 301 yds, 2 TD", "KR: 11-254 (23.1), 1 TD", "89-yd KR TD vs Lakeview"], tag: "Opening-kick TD vs Lakeview" },
  { team: "vr", no: "17", starter: false, first: "Leo", last: "Marchand", pron: "mar-SHAHN", pos: "WR", grade: "Jr", height: "5-10", weight: "165", lines: ["Listed at WR + DB"], tag: "" },
  { team: "vr", no: "14", starter: true, first: "Jalen", last: "Pemberton", pron: "PEM-ber-tun", pos: "WR", grade: "Jr", height: "6-0", weight: "172", lines: ["41 rec, 688 yds, 7 TD", "16.8 avg · Lng 72", "7-142 vs HP last year"], tag: "7-142 in last year’s meeting" },
  { team: "vr", no: "81", starter: false, first: "Sam", last: "Kowalczyk", pron: "koh-WALL-chick", pos: "WR", grade: "Sr", height: "6-3", weight: "195", lines: ["9 rec, 118 yds, 1 TD"], tag: "" },
  { team: "vr", no: "5", starter: true, first: "Elijah", last: "Banks", pron: "BANKS", pos: "WR", grade: "Sr", height: "6-1", weight: "175", lines: ["29 rec, 402 yds, 4 TD", "13.9 avg · Lng 51", "PR: 9-88"], tag: "" },
  { team: "vr", no: "19", starter: false, first: "Kai", last: "Tanaka", pron: "tah-NAH-kah", pos: "WR", grade: "So", height: "5-11", weight: "168", lines: ["Listed at WR + DB"], tag: "" },
  { team: "vr", no: "40", starter: true, first: "Mateo", last: "Reyes", pron: "RAY-ess", pos: "K/P", grade: "Jr", height: "5-11", weight: "170", lines: ["PAT 38/40 · FG 7/10, Lng 41", "31 punts, 36.2 avg"], tag: "" },
  { team: "vr", no: "90", starter: true, first: "Trey", last: "Holloway", pron: "HOL-oh-way", pos: "DE", grade: "Sr", height: "6-3", weight: "240", lines: ["38 tkl · 11 TFL · 7 sacks"], tag: "" },
  { team: "vr", no: "54", starter: false, first: "Andre", last: "Wilkes", pron: "WILKS", pos: "DL", grade: "So", height: "6-1", weight: "235", lines: ["10 tkl · 1 sack"], tag: "" },
  { team: "vr", no: "95", starter: true, first: "Luis", last: "Becerra", pron: "beh-SEH-rah", pos: "DT", grade: "Jr", height: "6-0", weight: "270", lines: ["29 tkl · 6 TFL · 2 sacks"], tag: "" },
  { team: "vr", no: "70", starter: true, first: "Hector", last: "Quintana", pron: "keen-TAH-nah", pos: "DT", grade: "Sr", height: "6-2", weight: "275", lines: ["24 tkl · 4 TFL"], tag: "" },
  { team: "vr", no: "75", starter: false, first: "Owen", last: "Pratt", pron: "PRAT", pos: "DL", grade: "Jr", height: "6-0", weight: "255", lines: ["7 tkl"], tag: "" },
  { team: "vr", no: "99", starter: true, first: "Jamal", last: "Rhodes", pron: "ROHDZ", pos: "DE", grade: "Sr", height: "6-2", weight: "230", lines: ["41 tkl · 9 TFL · 6 sacks · 2 PBU"], tag: "" },
  { team: "vr", no: "34", starter: true, first: "Javi", last: "Mendez", pron: "MEN-dez", pos: "OLB", grade: "Jr", height: "5-11", weight: "205", lines: ["52 tkl · 5 TFL · 1 sack"], tag: "" },
  { team: "vr", no: "56", starter: false, first: "Joel", last: "Barrera", pron: "bah-REH-rah", pos: "LB", grade: "So", height: "5-10", weight: "195", lines: ["12 tkl"], tag: "" },
  { team: "vr", no: "44", starter: true, first: "Brandon", last: "Yates", pron: "YAYTS", pos: "MLB", grade: "Sr", height: "6-1", weight: "220", lines: ["88 tkl · 8 TFL · 2 sacks", "1 FF · 1 FR"], tag: "Leads VR with 88 tackles" },
  { team: "vr", no: "45", starter: true, first: "Pete", last: "Sorensen", pron: "SOR-en-sen", pos: "OLB", grade: "So", height: "6-0", weight: "200", lines: ["37 tkl · 1 INT · 2 PBU"], tag: "" },
  { team: "vr", no: "2", starter: true, first: "Marcus", last: "Hale", pron: "HAYL", pos: "CB", grade: "Sr", height: "6-0", weight: "175", lines: ["27 tkl · 5 INT · 11 PBU"], tag: "League-high 5 INT" },
  { team: "vr", no: "25", starter: false, first: "Dylan", last: "Moss", pron: "MOSS", pos: "DB", grade: "So", height: "5-10", weight: "165", lines: ["6 tkl · 1 PBU"], tag: "" },
  { team: "vr", no: "21", starter: true, first: "Brody", last: "Kern", pron: "KURN", pos: "CB", grade: "Jr", height: "5-11", weight: "170", lines: ["22 tkl · 2 INT · 7 PBU"], tag: "" },
  { team: "vr", no: "23", starter: true, first: "Xavier", last: "Lowe", pron: "LOH", pos: "FS", grade: "Sr", height: "6-1", weight: "185", lines: ["49 tkl · 3 INT · 4 PBU"], tag: "" },
  { team: "vr", no: "24", starter: true, first: "Sean", last: "Fitzgerald", pron: "fits-JER-uld", pos: "SS", grade: "Jr", height: "6-0", weight: "190", lines: ["58 tkl · 3 TFL · 1 INT · 4 PBU"], tag: "" },
  { team: "vr", no: "26", starter: false, first: "Ty", last: "Abbott", pron: "AB-ut", pos: "S", grade: "So", height: "5-11", weight: "175", lines: ["9 tkl"], tag: "" },
  { team: "vr", no: "9", starter: true, first: "Nate", last: "Pruitt", pron: "PROO-it", pos: "NB", grade: "So", height: "5-9", weight: "160", lines: ["19 tkl · 3 PBU"], tag: "" },
  { team: "hp", no: "72", starter: true, first: "Gus", last: "Petrakis", pron: "peh-TRAH-kis", pos: "LT", grade: "Sr", height: "6-3", weight: "270", lines: ["19 pancakes"], tag: "" },
  { team: "hp", no: "65", starter: false, first: "Theo", last: "Banner", pron: "BAN-er", pos: "OL", grade: "So", height: "6-1", weight: "240", lines: ["Listed at OL"], tag: "" },
  { team: "hp", no: "63", starter: true, first: "Noah", last: "Lindgren", pron: "LIND-gren", pos: "LG", grade: "Jr", height: "6-2", weight: "258", lines: ["12 pancakes"], tag: "" },
  { team: "hp", no: "50", starter: true, first: "Isaac", last: "Teo", pron: "TAY-oh", pos: "C", grade: "Sr", height: "6-0", weight: "248", lines: ["Snapped all 10 games"], tag: "" },
  { team: "hp", no: "61", starter: false, first: "Jamal", last: "Okoye", pron: "oh-KOY-yay", pos: "OL", grade: "Jr", height: "6-0", weight: "245", lines: ["Listed at OL + DL"], tag: "" },
  { team: "hp", no: "67", starter: true, first: "Ray", last: "Baptiste", pron: "bap-TEEST", pos: "RG", grade: "Sr", height: "6-2", weight: "265", lines: ["15 pancakes"], tag: "" },
  { team: "hp", no: "79", starter: true, first: "Owen", last: "McCreary", pron: "muh-KREER-ee", pos: "RT", grade: "Sr", height: "6-5", weight: "290", lines: ["21 pancakes"], tag: "" },
  { team: "hp", no: "87", starter: true, first: "Caleb", last: "Wynn", pron: "WIN", pos: "TE", grade: "Sr", height: "6-3", weight: "220", lines: ["22 rec, 280 yds, 4 TD"], tag: "" },
  { team: "hp", no: "84", starter: true, first: "Rafe", last: "Doyle", pron: "DOYL", pos: "TE", grade: "Jr", height: "6-2", weight: "215", lines: ["5 rec, 48 yds"], tag: "" },
  { team: "hp", no: "28", starter: true, first: "Jordan", last: "Achebe", pron: "ah-CHAY-bay", pos: "RB", grade: "Sr", height: "5-11", weight: "195", lines: ["171 car, 1,102 yds, 13 TD", "6.4 avg · Lng 71 · 6x 100-yd"], tag: "Already past 1,000" },
  { team: "hp", no: "31", starter: false, first: "Andre", last: "Pike", pron: "PYKE", pos: "RB", grade: "So", height: "5-9", weight: "180", lines: ["34 car, 160 yds, 1 TD"], tag: "" },
  { team: "hp", no: "10", starter: true, first: "Dante", last: "Moreau", pron: "mor-OH", pos: "QB", grade: "Jr", height: "6-1", weight: "185", lines: ["118-197, 1,542 yds", "14 TD · 7 INT · 94.8 rate", "Rush: 52-210, 2 TD"], tag: "3 INT vs Ridgeline" },
  { team: "hp", no: "12", starter: false, first: "Ezra", last: "Bloom", pron: "BLOOM", pos: "QB", grade: "So", height: "6-2", weight: "180", lines: ["6-11, 58 yds"], tag: "" },
  { team: "hp", no: "8", starter: true, first: "Luca", last: "Ferrante", pron: "feh-RAHN-tay", pos: "WR", grade: "Jr", height: "5-11", weight: "170", lines: ["30 rec, 411 yds, 3 TD"], tag: "" },
  { team: "hp", no: "1", starter: true, first: "Kofi", last: "Mensah", pron: "MEN-sah", pos: "WR", grade: "Sr", height: "6-1", weight: "180", lines: ["48 rec, 760 yds, 8 TD", "15.8 avg · Lng 66", "KR: 14-312 (22.3)"], tag: "Leads HP in every receiving stat" },
  { team: "hp", no: "13", starter: false, first: "Rio", last: "Bennett", pron: "BEN-it", pos: "WR", grade: "So", height: "5-10", weight: "160", lines: ["Listed at WR + DB"], tag: "" },
  { team: "hp", no: "4", starter: true, first: "Tyler", last: "Nakamura", pron: "nah-kah-MOO-rah", pos: "WR", grade: "So", height: "5-10", weight: "165", lines: ["19 rec, 233 yds, 1 TD"], tag: "" },
  { team: "hp", no: "18", starter: true, first: "Finn", last: "Gallagher", pron: "GAL-uh-ger", pos: "K/P", grade: "Sr", height: "6-0", weight: "175", lines: ["38 punts, 38.9 avg", "PAT 27/29 · FG 6/9"], tag: "" },
  { team: "hp", no: "93", starter: true, first: "Darius", last: "Webb", pron: "", pos: "DE", grade: "Sr", height: "6-3", weight: "235", lines: ["33 tkl · 8 TFL · 5 sacks"], tag: "" },
  { team: "hp", no: "41", starter: false, first: "Kalani", last: "Akana", pron: "ah-KAH-nah", pos: "DE", grade: "So", height: "6-2", weight: "225", lines: ["9 tkl · 1 sack"], tag: "" },
  { team: "hp", no: "44", starter: true, first: "Andre", last: "Vasquez", pron: "vass-KEZ", pos: "DT", grade: "Sr", height: "6-3", weight: "245", lines: ["38 tkl · 9 TFL · 4 sacks", "1 blk FG"], tag: "Two-year starter" },
  { team: "hp", no: "76", starter: false, first: "Tomasz", last: "Nowak", pron: "NOH-vahk", pos: "DT", grade: "Jr", height: "6-1", weight: "265", lines: ["12 tkl · 2 TFL"], tag: "" },
  { team: "hp", no: "97", starter: true, first: "Sione", last: "Falo", pron: "FAH-loh", pos: "DT", grade: "Sr", height: "6-1", weight: "280", lines: ["24 tkl · 4 TFL · 2 sacks", "1 blk PAT"], tag: "" },
  { team: "hp", no: "90", starter: true, first: "Isaac", last: "Mbeki", pron: "em-BEK-ee", pos: "DE", grade: "Jr", height: "6-2", weight: "260", lines: ["29 tkl · 5 TFL · 3 sacks", "2 FR"], tag: "" },
  { team: "hp", no: "52", starter: true, first: "Eli", last: "Navarro", pron: "nuh-VAR-oh", pos: "OLB", grade: "So", height: "6-0", weight: "198", lines: ["41 tkl · 4 TFL · 1 INT"], tag: "" },
  { team: "hp", no: "35", starter: false, first: "Diego", last: "Serrano", pron: "seh-RAH-noh", pos: "LB", grade: "Jr", height: "5-11", weight: "200", lines: ["14 tkl"], tag: "" },
  { team: "hp", no: "11", starter: true, first: "Luis", last: "Okonkwo", pron: "oh-KONG-kwoh", pos: "MLB", grade: "Sr", height: "6-1", weight: "215", lines: ["71 tkl · 14 TFL · 8.5 sacks · 1 INT", "2 FF"], tag: "1.5 sacks from the HP record" },
  { team: "hp", no: "46", starter: false, first: "Malcolm", last: "Price", pron: "PRYSE", pos: "LB", grade: "So", height: "6-0", weight: "205", lines: ["11 tkl · 1 TFL"], tag: "" },
  { team: "hp", no: "32", starter: true, first: "Ben", last: "Marchetti", pron: "mar-KET-ee", pos: "OLB", grade: "Jr", height: "5-11", weight: "205", lines: ["54 tkl · 6 TFL · 2 INT · 3 PBU"], tag: "Leads HP in INT" },
  { team: "hp", no: "2", starter: true, first: "Kai", last: "Lindqvist", pron: "LIND-kvist", pos: "CB", grade: "Sr", height: "5-10", weight: "170", lines: ["31 tkl · 4 INT · 9 PBU", "PR: 12-140"], tag: "League-high 4 INT" },
  { team: "hp", no: "27", starter: false, first: "Jonah", last: "Silva", pron: "SIL-vah", pos: "CB", grade: "So", height: "5-10", weight: "165", lines: ["8 tkl · 2 PBU"], tag: "" },
  { team: "hp", no: "24", starter: true, first: "Cole", last: "Hensley", pron: "HENZ-lee", pos: "CB", grade: "Jr", height: "5-9", weight: "165", lines: ["22 tkl · 1 INT · 6 PBU"], tag: "" },
  { team: "hp", no: "20", starter: true, first: "Cyrus", last: "Abbasi", pron: "ah-BAH-see", pos: "FS", grade: "Sr", height: "6-0", weight: "180", lines: ["44 tkl · 2 INT · 5 PBU"], tag: "" },
  { team: "hp", no: "21", starter: true, first: "Rafael", last: "Duarte", pron: "DWAR-teh", pos: "SS", grade: "Jr", height: "6-0", weight: "185", lines: ["47 tkl · 2 TFL · 2 INT · 3 PBU"], tag: "Brother Mateo plays nickel" },
  { team: "hp", no: "9", starter: false, first: "Tobi", last: "Adeyemi-Walsh", pron: "", pos: "S", grade: "Jr", height: "5-11", weight: "175", lines: ["6 tkl"], tag: "" },
  { team: "hp", no: "6", starter: true, first: "Mateo", last: "Duarte", pron: "DWAR-teh", pos: "NB", grade: "So", height: "5-9", weight: "160", lines: ["19 tkl · 1 INT · 4 PBU"], tag: "Younger brother of #21 Rafael" },
];
