// Makes the upload engine's test files (Phase 3): made-up copies of the kinds
// of files announcers upload, in every type the engine takes. Every name here
// is invented; real rosters name minors and never go in the repo (TECH_RULES
// 10, .gitignore). Writes test/fixtures/uploads/ and an expected.json with
// what each file should read as, for `npm run eval:uploads`.
//
//   node scripts/make-upload-fixtures.mjs
//
// The HEIC copy is made with macOS's `sips`; elsewhere it's skipped.

import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import sharp from "sharp";
import writeExcelFile from "write-excel-file/node";

const OUT = fileURLToPath(new URL("../test/fixtures/uploads/", import.meta.url));
rmSync(OUT, { recursive: true, force: true });
mkdirSync(OUT, { recursive: true });

// =============================================================================
// The made-up teams
// =============================================================================

/** Lakeview varsity football: a "0" and a "00", and brothers sharing 7. */
const FOOTBALL = [
  ["0", "Marcus", "Okafor", "QB, DB", "Sr.", "6'1\"", "185"],
  ["00", "Dante", "Velasquez", "WR, S", "Jr.", "5'11\"", "170"],
  ["2", "Tobias", "Lindqvist", "RB, LB", "So.", "5'9\"", "190"],
  ["5", "Elijah", "Brennan-Moss", "WR, DB", "Sr.", "6'0\"", "175"],
  ["7", "Owen", "Harrow", "TE, DE", "Sr.", "6'3\"", "220"],
  ["7", "Wesley", "Harrow", "OL, DL", "Fr.", "6'2\"", "245"],
  ["11", "Rafael", "Quintanilla", "QB", "Jr.", "6'2\"", "195"],
  ["14", "Kenji", "Albright", "WR, CB", "Jr.", "5'10\"", "165"],
  ["22", "Isaiah", "Ferreira", "RB", "Sr.", "5'8\"", "185"],
  ["34", "Caleb", "Nwosu", "FB, LB", "Sr.", "6'0\"", "215"],
  ["52", "Mateo", "Szymanski", "OL, DL", "Jr.", "6'1\"", "260"],
  ["77", "Grant", "Delacroix Jr.", "OL", "Sr.", "6'4\"", "285"],
];

/** Lakeview JV football: same school, another level. */
const JV_FOOTBALL = [
  ["3", "Nico", "Barros", "QB", "So.", "5'9\"", "160"],
  ["8", "Liam", "Pettersen", "WR", "Fr.", "5'7\"", "140"],
  ["21", "Andre", "Kowalczyk", "RB", "So.", "5'8\"", "165"],
  ["60", "Sam", "Yoshida", "OL", "Fr.", "5'11\"", "230"],
];

const FOOTBALL_SCHEDULE = [
  ["8/21", "@", "Harbor Point (Harbor Point, CA)", "(W) 28 - 14", "Harbor Point High School"],
  ["8/28", "", "Ridgecrest Valley (Ridgecrest, CA)", "(L) 17 - 21", "Lakeview High School"],
  ["9/4", "", "St. Brendan (Fairfield, CA)", "(W) 35 - 7", "Lakeview High School"],
  ["9/11", "@", "Cedar Hollow (Cedar Hollow, CA)", "(W) 24 - 20", "Cedar Hollow High School"],
  ["9/18", "", "Mesa Grande (Mesa Grande, CA) *", "(L) 10 - 13", "Lakeview High School"],
  ["9/25", "@", "Pine Bluff (Pine Bluff, CA) *", "", "Pine Bluff High School"],
];

/** Bayside College women's basketball. */
const WBB = [
  ["1", "Amara", "Delgado-Reyes", "G", "5-7", "So.", "Fresno, CA", "pronounced ah-MAR-ah"],
  ["3", "Priya", "Raghunathan", "G", "5-5", "Fr.", "San Jose, CA", ""],
  ["10", "Hallie", "Strand", "F", "6-0", "So.", "Eugene, OR", ""],
  ["14", "Zoë", "Marchetti", "G/F", "5-10", "Fr.", "Reno, NV", ""],
  ["21", "Kiara", "Oyelaran", "C", "6-2", "So.", "Oakland, CA", ""],
  ["33", "Tessa", "Lindgren", "F", "5-11", "Fr.", "Boise, ID", ""],
];

/** Season stats: every roster player plus one who isn't on it (#40). Blank cells are "-". */
const WBB_STATS_COLUMNS = ["GP", "GS", "MIN", "FG-FGA", "3FG-3FGA", "FT-FTA", "REB", "AST", "STL", "PTS", "AVG"];
const WBB_STATS = [
  ["1", "Amara", "Delgado-Reyes", ["6", "6", "201", "35-88", "9-27", "22-30", "24", "31", "14", "101", "16.8"]],
  ["21", "Kiara", "Oyelaran", ["6", "6", "180", "30-55", "-", "12-20", "58", "4", "3", "72", "12.0"]],
  ["10", "Hallie", "Strand", ["6", "2", "142", "18-41", "5-14", "8-10", "31", "7", "6", "49", "8.2"]],
  ["14", "Zoë", "Marchetti", ["5", "-", "96", "11-30", "6-18", "2-4", "12", "9", "5", "30", "6.0"]],
  ["40", "Jordyn", "Achebe", ["4", "-", "40", "4-9", "-", "1-2", "9", "1", "2", "9", "2.3"]],
  ["3", "Priya", "Raghunathan", ["3", "-", "21", "1-6", "1-5", "-", "2", "3", "1", "3", "1.0"]],
];

const WBB_SCHEDULE = [
  ["2026-11-07", "Sat. Nov 7", "vs", "Coastline Tech", "W, 71-58"],
  ["2026-11-10", "Tue. Nov 10", "at", "Redwood Falls", "L, 60-64"],
  ["2026-11-14", "Sat. Nov 14", "vs", "Sierra Pines #", "W, 80-49"],
  ["2026-12-05", "Sat. Dec 5", "at", "Golden Plains #", ""],
];

/** Another school's stats, uploaded by mistake. */
const OTHER_STATS = [
  ["5", "Renata", "Voss", ["6", "6", "190", "29-70", "8-25", "10-14", "20", "22", "9", "76", "12.7"]],
  ["12", "Simone", "Achterberg", ["6", "4", "150", "20-48", "-", "15-19", "40", "6", "4", "55", "9.2"]],
];

// =============================================================================
// Writing PDFs: plain text at fixed columns, like the printed pages they copy
// =============================================================================

async function pdf(name, draw) {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  let page = doc.addPage([612, 792]);
  let y = 740;
  const pen = {
    text(text, x, size = 10, useBold = false) {
      // The standard fonts are WinAnsi: an accent that it can't draw is written without it.
      const safe = text.normalize("NFC").replace(/[^\x20-\x7eÀ-ÿ]/g, (ch) => ch.normalize("NFD")[0]);
      page.drawText(safe, { x, y, size, font: useBold ? bold : font, color: rgb(0.1, 0.1, 0.1) });
    },
    row(cells, xs, size = 10, useBold = false) {
      cells.forEach((cell, i) => pen.text(cell, xs[i], size, useBold));
      pen.down(size + 8);
    },
    down(by) {
      y -= by;
      if (y < 60) {
        page = doc.addPage([612, 792]);
        y = 740;
      }
    },
  };
  draw(pen);
  writeFileSync(OUT + name, await doc.save());
}

const ROSTER_X = [40, 75, 250, 340, 390, 440];

function footballRoster(pen, title, players) {
  pen.text("Lakeview HS", 40, 12, true);
  pen.text("Address", 330, 9);
  pen.down(14);
  pen.text(title, 40, 11);
  pen.text("1200 Shoreline Dr.", 330, 9);
  pen.down(30);
  pen.row(["#", "Name", "Pos.", "Gr.", "Ht.", "Wt."], ROSTER_X, 10, true);
  for (const [num, first, last, pos, gr, ht, wt] of players) pen.row([num, `${first} ${last}`, pos, gr, ht, wt], ROSTER_X);
}

await pdf("hs-football-roster.pdf", (pen) => footballRoster(pen, "26-27 Varsity Football Roster", FOOTBALL));
await pdf("hs-football-jv-roster.pdf", (pen) => footballRoster(pen, "26-27 JV Football Roster", JV_FOOTBALL));

// A team printed as its place and nickname in one heading, with no "Mascot"
// line: the nickname must still come out as the mascot (Jed, Dec 1: a Rams
// roster came back with no mascot).
await pdf("city-nickname-roster.pdf", (pen) => {
  pen.text("Bayport Mariners", 40, 16, true);
  pen.down(18);
  pen.text("2026-27 Varsity Football Roster", 40, 11);
  pen.down(28);
  pen.row(["#", "Name", "Pos.", "Gr.", "Ht.", "Wt."], ROSTER_X, 10, true);
  for (const [num, first, last, pos, gr, ht, wt] of FOOTBALL.slice(0, 6)) pen.row([num, `${first} ${last}`, pos, gr, ht, wt], ROSTER_X);
});

await pdf("hs-football-schedule.pdf", (pen) => {
  pen.text("Lakeview Football Schedule (2026-27)", 40, 14, true);
  pen.down(18);
  pen.text("Mascot Lakers    Team Varsity 2026    Overall 3-2    League 0-1", 40, 9);
  pen.down(24);
  pen.row(["Date", "Opponent", "Result"], [40, 110, 420], 10, true);
  for (const [date, at, opponent, result, place] of FOOTBALL_SCHEDULE) {
    pen.row([date, `${at ? "@ " : ""}${opponent}`, result], [40, 110, 420]);
    pen.text("7:00p", 40, 8);
    pen.text(`Location: ${place}`, 110, 8);
    pen.down(16);
  }
  pen.down(6);
  pen.text("* League game", 40, 8);
});

await pdf("college-wbb-roster.pdf", (pen) => {
  pen.text("Women's Basketball Roster -- 2026-27", 40, 14, true);
  pen.down(16);
  pen.text("Bayside College Athletics", 40, 10);
  pen.down(28);
  const xs = [40, 75, 230, 270, 320, 370, 470];
  pen.row(["No.", "Name", "Pos.", "Ht.", "Yr.", "Hometown", ""], xs, 10, true);
  for (const [num, first, last, pos, ht, yr, home, say] of WBB) pen.row([num, `${first} ${last}`, pos, ht, yr, home, say], xs, 9);
});

function statsSheet(pen, school, rows) {
  pen.text(`2026-27 Women's Basketball Statistics - ${school}`, 40, 13, true);
  pen.down(16);
  pen.text("Record: 4-2    Home: 2-1    Away: 1-1    Neutral: 1-0    Conf: 1-0", 40, 9);
  pen.down(26);
  const xs = [30, 50, 150, 175, 200, 230, 280, 330, 380, 410, 440, 470, 500];
  pen.row(["No.", "Player", ...WBB_STATS_COLUMNS], xs, 8, true);
  for (const [num, first, last, values] of rows) {
    pen.row([num, `${first} ${last}`, ...values], xs, 8);
    pen.row(["", "  Conference Only", "1", "1", "30", "5-11", "1-3", "2-2", "4", "3", "1", "13", "13.0"], xs, 7);
  }
  pen.row(["", "Total", "6", "", "1200", "", "", "", "", "", "", "", "70.1"], xs, 8, true);
}

await pdf("college-wbb-stats.pdf", (pen) => statsSheet(pen, "Bayside", WBB_STATS));
await pdf("other-school-stats.pdf", (pen) => statsSheet(pen, "Northgate", OTHER_STATS));

await pdf("college-wbb-schedule.pdf", (pen) => {
  pen.text("Women's Basketball Schedule -- 2026-27", 40, 14, true);
  pen.down(16);
  pen.text("Bayside College     Season 2026-27", 40, 10);
  pen.down(26);
  pen.row(["Date", "", "Opponent", "Result"], [40, 140, 170, 400], 10, true);
  for (const [, printed, at, opponent, result] of WBB_SCHEDULE) pen.row([printed, at.toUpperCase(), opponent, result], [40, 140, 170, 400]);
  pen.down(8);
  pen.text("# Conference game", 40, 8);
});

// =============================================================================
// The varsity roster again as a spreadsheet, a CSV, text, a picture and a photo
// =============================================================================

const header = ["#", "First", "Last", "Pos", "Gr", "Ht", "Wt"];
// Every cell a string, so "0" and "00" stay apart.
await writeExcelFile([header, ...FOOTBALL]).toFile(OUT + "hs-football-roster.xlsx");

const csvCell = (cell) => (/[",]/.test(cell) ? `"${cell.replace(/"/g, '""')}"` : cell);
writeFileSync(OUT + "hs-football-roster.csv", [header, ...FOOTBALL].map((row) => row.map(csvCell).join(",")).join("\n") + "\n");

writeFileSync(
  OUT + "hs-football-roster.txt",
  "Lakeview varsity football roster 2026\n\n" +
    FOOTBALL.map(([num, first, last, pos, gr, ht, wt]) => `#${num} ${first} ${last} - ${pos}, ${gr}, ${ht}, ${wt} lbs`).join("\n") +
    "\n",
);

const esc = (text) => text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/"/g, "&quot;");
const lines = FOOTBALL.map(
  ([num, first, last, pos, gr, ht, wt], i) =>
    `<text x="40" y="${130 + i * 34}">${esc(num)}</text><text x="110" y="${130 + i * 34}">${esc(`${first} ${last}`)}</text><text x="470" y="${130 + i * 34}">${esc(pos)}</text><text x="640" y="${130 + i * 34}">${esc(gr)}</text><text x="720" y="${130 + i * 34}">${esc(ht)}</text><text x="820" y="${130 + i * 34}">${esc(wt)}</text>`,
).join("");
const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="920" height="${170 + FOOTBALL.length * 34}"><rect width="100%" height="100%" fill="#fff"/><g font-family="Helvetica, Arial, sans-serif" font-size="22" fill="#111"><text x="40" y="50" font-size="28" font-weight="bold">Lakeview HS Varsity Football 2026</text><g font-weight="bold"><text x="40" y="95">#</text><text x="110" y="95">Name</text><text x="470" y="95">Pos</text><text x="640" y="95">Gr</text><text x="720" y="95">Ht</text><text x="820" y="95">Wt</text></g>${lines}</g></svg>`;
await sharp(Buffer.from(svg))
  .png()
  .toFile(OUT + "hs-football-roster.png");
await sharp(Buffer.from(svg))
  .webp({ quality: 90 })
  .toFile(OUT + "hs-football-roster.webp");

let heic = false;
if (process.platform === "darwin") {
  execFileSync("sips", ["-s", "format", "heic", OUT + "hs-football-roster.png", "--out", OUT + "hs-football-roster.heic"], { stdio: "ignore" });
  heic = existsSync(OUT + "hs-football-roster.heic");
}

// =============================================================================
// What each file should read as
// =============================================================================

const player = ([number, first, last, position, grade, height, weight]) => ({ number, first, last, position, grade, height, weight });
const varsity = FOOTBALL.map(player);
const expected = {
  "hs-football-roster.pdf": { kinds: ["roster"], level: "varsity", players: varsity, team: { school: "Lakeview", mascot: null, color: false } },
  "city-nickname-roster.pdf": { kinds: ["roster"], level: "varsity", players: varsity.slice(0, 6), team: { school: "Bayport", mascot: "Mariners", color: false } },
  "hs-football-jv-roster.pdf": { kinds: ["roster"], level: "jv", players: JV_FOOTBALL.map(player) },
  "hs-football-schedule.pdf": {
    kinds: ["schedule"],
    team: { school: "Lakeview", mascot: "Lakers", color: false },
    schedule: FOOTBALL_SCHEDULE.map(([date, at, opponent, result]) => ({
      // The season (2026-27) is printed, so the year is known.
      date: `2026-${date
        .split("/")
        .map((part) => part.padStart(2, "0"))
        .join("-")}`,
      opponent: opponent.replace(/ \*$/, ""),
      score: result || null,
      site: at ? "away" : "home",
      // "* League game" is printed, so an unmarked game is non-league.
      league: opponent.endsWith("*"),
    })),
  },
  "college-wbb-roster.pdf": {
    kinds: ["roster"],
    players: WBB.map(([number, first, last, position, height, grade, , say]) => ({
      number,
      first,
      last,
      position,
      grade,
      height,
      weight: null,
      pronunciation: say ? "ah-MAR-ah" : null,
    })),
  },
  "college-wbb-stats.pdf": {
    kinds: ["stats"],
    columns: WBB_STATS_COLUMNS,
    rows: WBB_STATS.map(([number, first, last, values]) => ({ number, first, last, values: values.map((v) => (v === "-" ? null : v)) })),
  },
  "other-school-stats.pdf": {
    kinds: ["stats"],
    columns: WBB_STATS_COLUMNS,
    rows: OTHER_STATS.map(([number, first, last, values]) => ({ number, first, last, values: values.map((v) => (v === "-" ? null : v)) })),
  },
  "college-wbb-schedule.pdf": {
    kinds: ["schedule"],
    schedule: WBB_SCHEDULE.map(([date, , at, opponent, result]) => ({
      date,
      opponent: opponent.replace(/ #$/, ""),
      score: result || null,
      site: at === "at" ? "away" : "home",
      league: opponent.endsWith("#") ? true : null,
    })),
  },
  "hs-football-roster.xlsx": { kinds: ["roster"], players: varsity },
  "hs-football-roster.csv": { kinds: ["roster"], players: varsity },
  // The text prints "185 lbs".
  "hs-football-roster.txt": { kinds: ["roster"], players: varsity.map((p) => ({ ...p, weight: `${p.weight} lbs` })) },
  "hs-football-roster.png": { kinds: ["roster"], players: varsity },
  "hs-football-roster.webp": { kinds: ["roster"], players: varsity },
  ...(heic ? { "hs-football-roster.heic": { kinds: ["roster"], players: varsity } } : {}),
};
writeFileSync(OUT + "expected.json", JSON.stringify(expected, null, 2) + "\n");
console.log(`Wrote ${Object.keys(expected).length} files and expected.json to test/fixtures/uploads/.`);
