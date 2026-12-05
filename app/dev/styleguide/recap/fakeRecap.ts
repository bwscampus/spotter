import type { MissedRow, RecapPlayer, RecapView } from "@/lib/recap/view";

// A made-up recap of the practice game (the Kettle Creek Comets at the Ashford
// Glen Falcons). Every name is invented (docs/TECH_RULES.md rule 10), and
// nothing here is read or saved.

const p = (team: "Falcons" | "Comets", jersey: string, first: string, last: string, pronunciation: string | null = null): RecapPlayer => ({
  id: `${team}-${jersey}`,
  teamId: team,
  team,
  jersey,
  first,
  last,
  pronunciation,
});

const hargrove = p("Comets", "3", "Tyson", "Hargrove");
const nwachukwu = p("Falcons", "00", "Obinna", "Nwachukwu", "oh-BEE-nah nwah-CHOO-koo");
const pruitt = p("Falcons", "0", "Jaylen", "Pruitt");
const radovanovic = p("Comets", "34", "Luka", "Radovanovic", "rah-doh-VAH-noh-vich");
const whitaker = p("Falcons", "3", "Tre", "Whitaker");
const przybylski = p("Falcons", "5", "Kacper", "Przybylski", "KAHT-sper shih-BIL-skee");
const szczepanski = p("Comets", "32", "Owen", "Szczepanski", "sheh-PAN-skee");
const tuipulotu = p("Comets", "13", "Siosaia", "Tuipulotu", "see-oh-SIGH-ah too-ee-poo-LOH-too");
const nguyen = p("Comets", "1", "Bao", "Nguyen", "BOW WIN");
const echeverria = p("Comets", "4", "Santiago", "Echeverria", "eh-cheh-veh-REE-ah");
const kowalczyk = p("Falcons", "20", "Aiden", "Kowalczyk", "koh-VAHL-chik");
const boateng = p("Comets", "25", "Kwame", "Boateng", "KWAH-may BWAH-teng");
const carter = p("Comets", "23", "Darius", "Carter");

const missed = (player: RecapPlayer, heldBack: number, closedFast: number, tapped: number): MissedRow => ({ player, heldBack, closedFast, tapped });

const full: RecapView = {
  gameId: "practice",
  startsAt: "2026-12-12T03:00:00.000Z",
  gameDate: "2026-12-11",
  teams: [
    { name: "Kettle Creek Comets", score: 51 },
    { name: "Ashford Glen Falcons", score: 58 },
  ],
  joiner: "at",
  saved: true,
  tiles: 212,
  said: [
    { player: hargrove, count: 31 },
    { player: nwachukwu, count: 27 },
    { player: pruitt, count: 22 },
    { player: radovanovic, count: 19 },
    { player: whitaker, count: 14 },
  ],
  missed: [
    missed(przybylski, 4, 0, 0),
    missed(szczepanski, 2, 1, 0),
    missed(nguyen, 0, 0, 3),
    missed(tuipulotu, 0, 2, 0),
    missed(echeverria, 1, 0, 0),
    missed(kowalczyk, 1, 0, 0),
    missed(boateng, 0, 0, 2),
    missed(carter, 0, 1, 0),
  ],
  dropped: [],
};

/** What the mic wrote, as only the laptop that called the game knows it. */
export const fakeHeard: Record<string, string> = {
  [przybylski.id]: "Shabilsky",
  [szczepanski.id]: "Shepansky",
  [echeverria.id]: "Echevarria",
};

export const FIX_OPEN = przybylski.id;

export type RecapState = "full" | "fix" | "fix-typed" | "new" | "empty" | "old" | "roster-changed";

export function fakeRecap(state: RecapState): RecapView {
  const noScore: RecapView["teams"] = [
    { name: full.teams[0].name, score: null },
    { name: full.teams[1].name, score: null },
  ];
  switch (state) {
    // Straight after End game: nothing typed yet.
    case "new":
      return { ...full, teams: noScore };
    // The mic was never turned on, and nothing was opened.
    case "empty":
      return { ...full, teams: noScore, tiles: 0, said: [], missed: [] };
    // A game ended before recaps were kept.
    case "old":
      return { ...full, saved: false, tiles: 0, said: [], missed: [] };
    // The Comets' roster was uploaded again after the game.
    case "roster-changed":
      return {
        ...full,
        said: full.said.filter((row) => row.player.team === "Falcons"),
        missed: full.missed.filter((row) => row.player.team === "Falcons"),
        dropped: [{ team: "Comets", why: "uploaded" }],
      };
    default:
      return full;
  }
}
