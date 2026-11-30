// The made-up teams the practice call (fixtures/practice-call.txt) is read
// against. Every school and player here is invented; none is a real person.
// A name the script says must be on one of these rosters, and a number it says
// must belong to exactly one player across both.

export interface PracticePlayer {
  jersey: string;
  first_name: string;
  last_name: string;
  position: string;
}

export interface PracticeTeam {
  school: string;
  mascot: string;
  players: PracticePlayer[];
}

export const AWAY: PracticeTeam = {
  school: "Westmere",
  mascot: "Gulls",
  players: [
    { jersey: "22", first_name: "Rafe", last_name: "Castellano", position: "RB" },
    { jersey: "14", first_name: "Theo", last_name: "Pemberton", position: "WR" },
    { jersey: "7", first_name: "Ansel", last_name: "Ashby", position: "QB" },
  ],
};

export const HOME: PracticeTeam = {
  school: "Northfield",
  mascot: "Bears",
  players: [
    { jersey: "44", first_name: "Gideon", last_name: "Whitford", position: "LB" },
    { jersey: "9", first_name: "Marlo", last_name: "Delacroix", position: "DB" },
    { jersey: "3", first_name: "Kip", last_name: "Nakamura", position: "QB" },
  ],
};

/**
 * What the call puts up, in the order it is said: two surnames, then "number
 * fourteen". The newest card is the hero; the two before sit under it.
 */
export const EXPECTED = { hero: "Pemberton", older: ["Whitford", "Castellano"] } as const;
