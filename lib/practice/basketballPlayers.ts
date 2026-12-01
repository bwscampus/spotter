import type { PracticePlayer } from "./players";

// =============================================================================
// The practice game's basketball teams: Valley Ridge at Mesa Verde. Every
// player is made up. These are the sample teams from the board designs
// (design/canvas/project/GameBoard.dc.html), copied here as plain data.
//
// Made-up data only: never put a real player or a real roster in this file.
// =============================================================================

// prettier-ignore
export const PRACTICE_BASKETBALL_PLAYERS: readonly PracticePlayer[] = [
  { team: "vr", no: "00", starter: true, first: "Jalen", last: "Pemberton", pron: "PEM-ber-tun", pos: "G", grade: "Jr", height: "6-0", weight: "", lines: ["14.6 PPG · 3.1 RPG · 4.8 APG", "38 3PM · 81% FT · High 27"], tag: "Leads VR in assists" },
  { team: "vr", no: "0", starter: true, first: "Nico", last: "Abara", pron: "ah-BAR-ah", pos: "G", grade: "So", height: "5-9", weight: "", lines: ["11.2 PPG · 2.4 RPG · 3.0 APG", "29 3PM · 74% FT · High 22"], tag: "" },
  { team: "vr", no: "1", starter: false, first: "Jordan", last: "Ellis", pron: "EL-iss", pos: "G", grade: "Sr", height: "6-1", weight: "", lines: ["4.1 PPG · 1.2 RPG · 1.4 APG", "8 3PM · 70% FT · High 12"], tag: "" },
  { team: "vr", no: "2", starter: false, first: "Marcus", last: "Hale", pron: "HAYL", pos: "G", grade: "Sr", height: "6-0", weight: "", lines: ["3.0 PPG · 1.6 RPG · 0.9 APG", "5 3PM · 64% FT · High 9"], tag: "" },
  { team: "vr", no: "4", starter: false, first: "Ryan", last: "Choi", pron: "CHOY", pos: "G", grade: "So", height: "5-10", weight: "", lines: ["2.2 PPG · 0.8 RPG · 1.1 APG", "4 3PM · 75% FT · High 8"], tag: "" },
  { team: "vr", no: "5", starter: true, first: "Elijah", last: "Banks", pron: "BANKS", pos: "F", grade: "Sr", height: "6-3", weight: "", lines: ["16.9 PPG · 7.2 RPG · 1.8 APG", "22 3PM · 69% FT · High 33"], tag: "33 vs Lakeview, season high" },
  { team: "vr", no: "10", starter: false, first: "Gavin", last: "Shore", pron: "SHOR", pos: "G", grade: "Jr", height: "6-1", weight: "", lines: ["3.8 PPG · 1.5 RPG · 1.0 APG", "9 3PM · 72% FT · High 11"], tag: "" },
  { team: "vr", no: "11", starter: false, first: "Mason", last: "Doyle", pron: "DOYL", pos: "F", grade: "Jr", height: "6-4", weight: "", lines: ["4.4 PPG · 3.9 RPG · 0.5 APG", "1 3PM · 58% FT · High 12"], tag: "" },
  { team: "vr", no: "13", starter: true, first: "Tyrese", last: "Grant", pron: "GRANT", pos: "F", grade: "Sr", height: "6-5", weight: "", lines: ["12.3 PPG · 8.9 RPG · 1.1 APG", "4 3PM · 63% FT · High 21"], tag: "5 double-doubles" },
  { team: "vr", no: "15", starter: false, first: "Luca", last: "Romano", pron: "roh-MAH-noh", pos: "G", grade: "So", height: "6-0", weight: "", lines: ["1.9 PPG · 0.7 RPG · 0.6 APG", "3 3PM · 67% FT · High 7"], tag: "" },
  { team: "vr", no: "20", starter: false, first: "Omar", last: "Haddad", pron: "hah-DAHD", pos: "F", grade: "Jr", height: "6-3", weight: "", lines: ["2.7 PPG · 2.2 RPG · 0.3 APG", "0 3PM · 55% FT · High 8"], tag: "" },
  { team: "vr", no: "22", starter: false, first: "Marco", last: "Castellano", pron: "kass-teh-YAH-no", pos: "G", grade: "Sr", height: "5-10", weight: "", lines: ["3.3 PPG · 1.0 RPG · 1.7 APG", "6 3PM · 80% FT · High 10"], tag: "" },
  { team: "vr", no: "24", starter: false, first: "Sean", last: "Fitzgerald", pron: "fits-JER-uld", pos: "F", grade: "Jr", height: "6-2", weight: "", lines: ["1.4 PPG · 1.9 RPG · 0.2 APG", "0 3PM · 50% FT · High 6"], tag: "" },
  { team: "vr", no: "32", starter: true, first: "Elias", last: "Ward", pron: "WARD", pos: "C", grade: "Sr", height: "6-7", weight: "", lines: ["9.8 PPG · 9.4 RPG · 0.9 APG", "0 3PM · 58% FT · High 19"], tag: "2.6 blocks a game, league best" },
  { team: "vr", no: "44", starter: false, first: "Brandon", last: "Yates", pron: "YAYTS", pos: "C", grade: "Sr", height: "6-6", weight: "", lines: ["2.9 PPG · 3.4 RPG · 0.2 APG", "0 3PM · 52% FT · High 9"], tag: "" },
  { team: "mv", no: "00", starter: true, first: "Mateo", last: "Villanueva", pron: "vee-yah-NWAY-vah", pos: "G", grade: "Sr", height: "6-1", weight: "", lines: ["21.3 PPG · 4.2 RPG · 5.1 APG", "52 3PM · 86% FT · High 38"], tag: "38 vs Pinecrest" },
  { team: "mv", no: "0", starter: false, first: "Kenji", last: "Watanabe", pron: "wah-tah-NAH-beh", pos: "G", grade: "Jr", height: "5-11", weight: "", lines: ["5.6 PPG · 1.4 RPG · 2.2 APG", "14 3PM · 79% FT · High 15"], tag: "" },
  { team: "mv", no: "2", starter: true, first: "Isaiah", last: "Adeyemi", pron: "ah-DAY-yeh-mee", pos: "F", grade: "Sr", height: "6-4", weight: "", lines: ["13.5 PPG · 7.8 RPG · 2.0 APG", "11 3PM · 71% FT · High 24"], tag: "" },
  { team: "mv", no: "3", starter: false, first: "Cole", last: "Brennan", pron: "BREN-un", pos: "G", grade: "So", height: "6-0", weight: "", lines: ["2.4 PPG · 0.9 RPG · 1.0 APG", "5 3PM · 68% FT · High 9"], tag: "" },
  { team: "mv", no: "5", starter: true, first: "Diego", last: "Fuentes", pron: "FWEN-tess", pos: "G", grade: "Jr", height: "6-2", weight: "", lines: ["10.1 PPG · 3.3 RPG · 3.9 APG", "33 3PM · 80% FT · High 20"], tag: "" },
  { team: "mv", no: "10", starter: false, first: "Amari", last: "Booker", pron: "BOOK-er", pos: "F", grade: "Jr", height: "6-3", weight: "", lines: ["4.0 PPG · 3.1 RPG · 0.6 APG", "2 3PM · 61% FT · High 11"], tag: "" },
  { team: "mv", no: "11", starter: true, first: "Nikolai", last: "Petrov", pron: "PEH-trov", pos: "F", grade: "Sr", height: "6-5", weight: "", lines: ["8.7 PPG · 5.5 RPG · 1.3 APG", "7 3PM · 66% FT · High 17"], tag: "" },
  { team: "mv", no: "12", starter: false, first: "Jace", last: "Holloway", pron: "HOL-oh-way", pos: "G", grade: "So", height: "5-10", weight: "", lines: ["1.8 PPG · 0.6 RPG · 0.8 APG", "3 3PM · 70% FT · High 6"], tag: "" },
  { team: "mv", no: "14", starter: false, first: "Samir", last: "Nasser", pron: "NAS-er", pos: "F", grade: "Jr", height: "6-4", weight: "", lines: ["2.6 PPG · 2.4 RPG · 0.4 APG", "1 3PM · 57% FT · High 8"], tag: "" },
  { team: "mv", no: "20", starter: false, first: "Ty", last: "Bell", pron: "BEL", pos: "G", grade: "Fr", height: "5-9", weight: "", lines: ["1.1 PPG · 0.3 RPG · 0.5 APG", "2 3PM · 75% FT · High 5"], tag: "" },
  { team: "mv", no: "21", starter: true, first: "Ezekiel", last: "Mbatha", pron: "em-BAH-tah", pos: "C", grade: "Sr", height: "6-8", weight: "", lines: ["11.7 PPG · 10.6 RPG · 1.2 APG", "0 3PM · 61% FT · High 23"], tag: "League-best 10.6 rebounds" },
  { team: "mv", no: "23", starter: false, first: "Cruz", last: "Delgado", pron: "del-GAH-doh", pos: "F", grade: "So", height: "6-2", weight: "", lines: ["2.0 PPG · 1.7 RPG · 0.3 APG", "0 3PM · 60% FT · High 7"], tag: "" },
  { team: "mv", no: "24", starter: false, first: "Owen", last: "Hartley", pron: "HART-lee", pos: "G", grade: "Jr", height: "6-0", weight: "", lines: ["3.1 PPG · 1.1 RPG · 1.2 APG", "7 3PM · 73% FT · High 10"], tag: "" },
  { team: "mv", no: "30", starter: false, first: "Felix", last: "Ortega", pron: "or-TAY-gah", pos: "F", grade: "Jr", height: "6-5", weight: "", lines: ["2.2 PPG · 2.6 RPG · 0.2 APG", "0 3PM · 54% FT · High 8"], tag: "" },
  { team: "mv", no: "33", starter: false, first: "Grant", last: "Sato", pron: "SAH-toh", pos: "C", grade: "Jr", height: "6-6", weight: "", lines: ["3.4 PPG · 4.1 RPG · 0.3 APG", "0 3PM · 49% FT · High 10"], tag: "" },
];
