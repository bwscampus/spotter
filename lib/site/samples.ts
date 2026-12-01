// =============================================================================
// The made-up players and colours the website's pictures use. They are the
// same two teams as the practice game (lib/practice/players.ts). Made-up data
// only: never a real player or school.
// =============================================================================

export interface SamplePlayer {
  no: string;
  /** The team's own colour, which is data, not a design token. */
  color: string;
  first: string;
  last: string;
  /** The pronunciation in three parts: before the stressed syllable, the stressed one, after it. */
  pron: { before: string; stressed: string; after: string };
  pos: string;
  vitals: string;
  lines: string[];
  tag?: string;
}

export const VALLEY_RIDGE = "#1B2A4A";
export const HARBOR_PREP = "#6E1A2B";
export const MESA_VERDE = "#1F5B3A";

export const OKONKWO: SamplePlayer = {
  no: "11",
  color: HARBOR_PREP,
  first: "Luis",
  last: "Okonkwo",
  pron: { before: "oh-", stressed: "KONG", after: "-kwoh" },
  pos: "LB",
  vitals: "6-1 · 215 · Sr",
  lines: ["71 tkl · 14 TFL · 8.5 sacks"],
};

export const CASTELLANO: SamplePlayer = {
  no: "22",
  color: VALLEY_RIDGE,
  first: "Marco",
  last: "Castellano",
  pron: { before: "kass-teh-", stressed: "YAH", after: "-no" },
  pos: "RB",
  vitals: "5-10 · 185 · Sr",
  lines: ["146 car, 943 yds, 11 TD"],
};

export const ABARA: SamplePlayer = {
  no: "3",
  color: VALLEY_RIDGE,
  first: "Nico",
  last: "Abara",
  pron: { before: "ah-", stressed: "BAR", after: "-ah" },
  pos: "WR",
  vitals: "5-9 · 160 · So",
  lines: ["23 rec, 301 yds, 2 TD"],
};

export const WHITFORD: SamplePlayer = {
  no: "7",
  color: VALLEY_RIDGE,
  first: "Theo",
  last: "Whitford",
  pron: { before: "", stressed: "WIT", after: "-ferd" },
  pos: "QB",
  vitals: "6-2 · 190 · Sr",
  lines: ["142-221, 1,884 yds", "19 TD · 4 INT · 112.6 rate", "Rush: 41-166, 3 TD"],
  tag: "TD pass in 9 straight",
};
