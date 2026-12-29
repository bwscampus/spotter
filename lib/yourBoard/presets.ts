import { PART, type BoardFacts, type Part } from "./compose";

// =============================================================================
// The approved designs (Jed, Dec 26, 2026, and that night's notes on them), one
// for each kind of board announcers use, written the way the upload's read
// answers. They're the choices when a read got the layout wrong ("Pick another
// layout"), and what the tests draw. Nothing here is a real announcer's board.
// =============================================================================

export type Preset = { id: string; name: string; facts: BoardFacts };

const part = (has: Part["has"], row: number, col: number, more: Partial<Part> = {}): Part => ({ ...PART, has, row, col, ...more });
/** Players: who, how many in full, how many across. */
const group = (row: number, col: number, title: string | null, who: string[], shown: number, across: number, more: Partial<Part> = {}): Part =>
  part("players", row, col, { title, who, shown, across, width: across, ...more });

const PASS = ["C-A", "YDS", "TD", "INT"];
const RUSH = ["CAR", "YDS", "TD", "AVG"];
const CATCH = ["REC", "YDS", "TD", "AVG"];
const STOP = ["TKL", "TFL", "SCK", "INT"];
const COVER = ["TKL", "INT", "PBU", "TFL"];
const KICK = ["FG", "LONG", "XP"];
const PUNT = ["PUNTS", "AVG", "LONG"];
const OL = ["LT", "LG", "C", "RG", "RT"];

const football = (facts: Omit<BoardFacts, "sport">): BoardFacts => ({ sport: "football", ...facts });
const offense = (parts: Part[]) => parts.map((p) => ({ ...p, unit: "offense" as const }));
const defense = (parts: Part[]) => parts.map((p) => ({ ...p, unit: "defense" as const }));

export const PRESETS: Record<string, Preset[]> = {
  football: [
    {
      id: "fb1",
      name: "Two-deep depth chart",
      facts: football({
        teams: "beside",
        shared: [{ at: "left", has: ["storylines", "matchup", "stats", "coach", "last"] }],
        bar: ["record", "league"],
        parts: [
          ...offense([
            group(0, 0, "Running backs", ["RB", "FB"], 3, 1, { stats: RUSH }),
            group(0, 1, "Quarterbacks", ["QB"], 2, 1, { stats: PASS }),
            group(0, 2, "Receivers", ["WR"], 3, 1, { stats: CATCH }),
            group(1, 0, "Offensive line", ["OL"], 5, 5, { spots: OL }),
            group(2, 0, "Tight ends", ["TE"], 2, 2, { stats: ["REC", "YDS", "TD"], width: 2 }),
            group(2, 1, "Kicker", ["K"], 1, 1, { stats: KICK }),
            group(2, 2, "Punter", ["P"], 1, 1, { stats: PUNT }),
          ]),
          ...defense([
            group(0, 0, "Defensive line", ["DL"], 4, 4, { stats: STOP }),
            group(1, 0, "Linebackers", ["LB"], 3, 3, { stats: STOP }),
            group(2, 0, "Secondary", ["DB"], 4, 4, { stats: COVER }),
          ]),
        ],
        player: { shape: "box", form: "strip", notes: 4, bio: ["position", "year", "height", "weight"], last: true },
        look: { number: "block", name: "wide", first: "above", lines: "heavy" },
      }),
    },
    {
      id: "fb2",
      name: "Offense facing defense",
      facts: football({
        teams: "b over a",
        shared: [{ at: "left", has: ["storylines", "matchup", "coach", "quarters", "last"] }],
        bar: ["record", "league", "coach"],
        parts: [
          ...defense([
            group(0, 0, "Secondary", ["DB"], 4, 4, { spots: ["CB", "FS", "SS", "CB"], stats: ["TKL", "INT", "PBU"] }),
            group(1, 0, "Linebackers", ["LB"], 3, 3, { spots: ["WLB", "MLB", "SLB"], stats: ["TKL", "TFL", "SCK"] }),
            group(2, 0, "Defensive line", ["DL"], 4, 4, { spots: ["DE", "DT", "DT", "DE"], stats: ["TKL", "TFL", "SCK"] }),
          ]),
          ...offense([
            group(0, 0, "Offensive line", ["OL"], 5, 5, { spots: OL, shape: "name" }),
            group(1, 0, "Receivers and backs", ["WR", "TE", "QB", "RB"], 6, 6, {
              spots: ["WR", "TE", "QB", "RB", "SLOT", "WR"],
              stats: ["C-A", "CAR", "REC", "YDS", "TD"],
            }),
            group(2, 0, "Kickers", ["K"], 1, 1, { shape: "line", stats: KICK }),
            group(2, 1, "Punters", ["P"], 1, 1, { shape: "line", stats: PUNT }),
          ]),
        ],
        player: { shape: "box", form: "list", at: "beside", notes: 3 },
        look: { number: "box", name: "condensed", tinted: true, first: "above" },
      }),
    },
    {
      id: "fb3",
      name: "Highlighted note cards",
      facts: football({
        teams: "beside",
        shared: [],
        bar: ["record", "league", "coach"],
        parts: [
          ...offense([
            group(0, 0, "Offensive line", ["OL"], 5, 5, { spots: OL, shape: "name" }),
            group(1, 0, "Quarterbacks", ["QB"], 1, 1, { stats: PASS }),
            group(1, 0, "Running backs", ["RB", "FB"], 2, 1, { stats: RUSH }),
            part("storylines", 1, 1),
            part("coach", 1, 1),
            part("stats", 1, 1),
            part("quarters", 1, 1),
            group(2, 0, "Receivers", ["WR"], 4, 2, { stats: CATCH, width: 2 }),
            group(3, 0, "Tight ends", ["TE"], 1, 1, { stats: CATCH }),
            group(3, 1, "Kicker", ["K"], 1, 1, { stats: KICK }),
            group(3, 2, "Punter", ["P"], 1, 1, { stats: PUNT }),
          ]),
          ...defense([
            group(0, 0, "Defensive line", ["DL"], 4, 2, { stats: STOP }),
            group(1, 0, "Linebackers", ["LB"], 3, 1, { stats: STOP }),
            part("storylines", 1, 1),
            part("coach", 1, 1),
            part("stats", 1, 1),
            part("quarters", 1, 1),
            group(2, 0, "Secondary", ["DB"], 4, 2, { stats: COVER }),
          ]),
        ],
        player: { shape: "box", form: "line", notes: 5, last: true },
        look: { number: "cell", name: "condensed", tinted: true, first: "before", lines: "team", mark: "black" },
      }),
    },
    {
      id: "fb4",
      name: "Grid with a roster by number",
      facts: football({
        teams: "beside",
        shared: [
          { at: "left", has: ["storylines", "stats", "coach", "results"] },
          { at: "right", has: ["roster"], width: 0.36 },
        ],
        bar: ["record", "league"],
        parts: [
          ...offense([
            group(0, 0, "Offensive line", ["OL"], 5, 5, { spots: OL, shape: "name", width: 5 }),
            group(1, 0, "Quarterbacks", ["QB"], 1, 1, { stats: PASS }),
            group(1, 1, "Running backs", ["RB", "FB"], 2, 2, { stats: RUSH, width: 2 }),
            group(2, 0, "Receivers", ["WR"], 3, 3, { stats: CATCH }),
            group(3, 0, "Tight ends", ["TE"], 1, 1, { stats: CATCH }),
            group(3, 1, "Kicker", ["K"], 1, 1, { stats: KICK }),
            group(3, 2, "Punter", ["P"], 1, 1, { stats: PUNT }),
          ]),
          ...defense([
            group(0, 0, "Defensive line", ["DL"], 4, 2, { stats: STOP }),
            group(1, 0, "Linebackers", ["LB"], 3, 3, { stats: STOP }),
            group(2, 0, "Secondary", ["DB"], 4, 2, { stats: COVER }),
          ]),
        ],
        player: { shape: "box", form: "strip", notes: 4, last: true },
        look: { number: "circle", name: "condensed", first: "above", corners: "round", lines: "team" },
      }),
    },
    {
      id: "fb5",
      name: "Position list",
      facts: football({
        teams: "beside",
        shared: [
          { at: "top", has: ["storylines"] },
          { at: "bottom", has: ["coach", "stats", "last", "next", "results"] },
        ],
        bar: ["record", "league"],
        parts: [
          ...offense([
            group(0, 0, "Quarterbacks", ["QB"], 2, 1, { shape: "box", stats: PASS, width: 1 }),
            group(0, 0, "Offensive line", ["OL"], 5, 1, { spots: OL, shape: "name", down: true, width: 1 }),
            group(0, 0, "Kickers", ["K"], 1, 1, { stats: KICK, width: 1 }),
            group(0, 0, "Punters", ["P"], 1, 1, { stats: PUNT, width: 1 }),
            group(0, 1, "Skill players", ["RB", "FB", "WR", "TE"], 9, 1, { byNumber: true, width: 1.6 }),
          ]),
          ...defense([group(0, 0, "Defense", ["DL", "LB", "DB"], 14, 2, { shape: "box", byNumber: true, down: true, stats: STOP })]),
        ],
        player: {
          shape: "row",
          form: "line",
          at: "under",
          second: "career",
          notes: 2,
          bio: ["position", "year", "height", "weight", "home"],
          last: true,
        },
        look: {
          number: "block",
          name: "condensed",
          first: "above",
          joined: true,
          inks: { season: "ink-blue", second: null, last: "ink-red" },
        },
      }),
    },
  ],
  basketball: [
    {
      // Jed, Dec 29: the home team over the away team, each one's storylines on its own side, the matchup at the bottom right.
      id: "bb0",
      name: "Home team over away team",
      facts: {
        sport: "basketball",
        teams: "b over a",
        rails: true,
        only: true,
        shared: [{ at: "right", has: ["storylines", "matchup"] }],
        bar: ["record", "league", "coach"],
        parts: [
          group(0, 0, "Starters", ["START"], 2, 2, { width: 2 }),
          group(0, 1, "Bench", ["BENCH"], 7, 1, { shape: "line", stats: ["PPG", "RPG"], width: 3 }),
          part("backups", 0, 1),
          group(0, 2, "Starters", ["START"], 3, 3, { width: 3 }),
          part("upcoming", 1, 0),
        ],
        player: { shape: "box", form: "list", stats: ["PPG", "RPG", "APG", "FG%", "3P%", "FT%"], bio: ["position", "year", "height"], notes: 3 },
        look: { number: "plain", name: "condensed", first: "above" },
      },
    },
    {
      id: "bb1",
      name: "Number rows with a stat grid",
      facts: {
        sport: "basketball",
        teams: "beside",
        shared: [],
        bar: ["record", "league", "next"],
        parts: [
          part("storylines", 0, 0),
          group(1, 0, null, ["ALL"], 12, 1, { byNumber: true }),
          part("backups", 2, 0, { title: "Also dressed" }),
          part("coach", 3, 0),
          part("last", 3, 1),
          part("next", 3, 2),
          part("stats", 4, 0),
          part("notes", 4, 0),
        ],
        player: {
          shape: "row",
          form: "grid",
          at: "beside",
          stats: ["PTS", "FG%", "MIN", "REB", "3P%", "STL", "AST", "FT%", "BLK"],
          bio: ["position", "year", "height", "home"],
          notes: 3,
          last: true,
        },
        look: { number: "block", name: "wide", first: "before", shade: true, joined: true },
      },
    },
    {
      id: "bb2",
      name: "Two teams, notes in the middle",
      facts: {
        sport: "basketball",
        teams: "beside",
        shared: [{ at: "middle", width: 0.6, has: ["storylines", "matchup", "coach", "stats", "notes", "last", "next", "results"] }],
        bar: ["record", "league"],
        parts: [group(0, 0, null, ["ALL"], 12, 1), part("backups", 1, 0, { title: "Bench" })],
        player: {
          shape: "row",
          form: "line",
          at: "under",
          stats: ["PTS", "REB", "AST", "FG%", "3P%", "FT%"],
          bio: ["position", "year", "height"],
          notes: 3,
          last: true,
        },
        look: { number: "block", name: "condensed", first: "above" },
      },
    },
    {
      id: "bb3",
      name: "Four-across boxes",
      facts: {
        sport: "basketball",
        teams: "beside",
        shared: [],
        bar: ["record", "league", "coach"],
        parts: [
          part("starters", 0, 0),
          part("next", 0, 1),
          part("coach", 0, 2),
          part("storylines", 1, 0),
          group(2, 0, null, ["ALL"], 12, 4),
          part("backups", 3, 0, { title: "Bench" }),
        ],
        player: { shape: "box", form: "list", at: "beside", stats: ["PTS", "FG%", "FT%", "REB", "AST"], bio: ["position", "year", "height"], notes: 3 },
        look: { number: "plain", name: "condensed", first: "above" },
      },
    },
    {
      id: "bb4",
      name: "Notes bands",
      facts: {
        sport: "basketball",
        teams: "beside",
        shared: [],
        bar: ["record", "league", "next"],
        parts: [
          part("storylines", 0, 0),
          group(1, 0, "Starters", ["START"], 5, 1, { width: 1 }),
          group(2, 0, "Other players", ["BENCH"], 10, 1, { shape: "line", stats: ["PPG", "RPG", "APG"], width: 1 }),
          part("last", 3, 0),
          part("coach", 3, 0),
          part("stats", 3, 0),
          part("notes", 3, 0),
        ],
        player: {
          shape: "row",
          bar: true,
          form: "grid",
          at: "beside",
          stats: ["PPG", "FG%", "GP/GS", "RPG", "3PT%", "MIN", "APG", "FT%", "STL"],
          bio: ["position", "year", "height", "weight", "home", "from"],
          notes: 4,
          last: true,
        },
        look: { number: "plain", name: "condensed", first: "above" },
      },
    },
    {
      id: "bb5",
      name: "Stat table, averages over totals",
      facts: {
        sport: "basketball",
        teams: "beside",
        shared: [
          { at: "top", has: ["storylines"] },
          { at: "bottom", has: ["coach", "stats", "last", "next"] },
        ],
        bar: ["record", "league", "coach"],
        parts: [group(0, 0, null, ["ALL"], 12, 1), part("backups", 1, 0, { title: "Bench" })],
        player: {
          shape: "row",
          form: "columns",
          stats: ["GP/GS", "MIN", "PTS", "REB", "AST", "STL", "BLK", "FG%", "3P%", "FT%"],
          second: "totals",
          notes: 1,
          last: false,
        },
        look: { number: "block", name: "condensed", first: "above", joined: true },
      },
    },
    {
      id: "bb6",
      name: "Score sheet, starters on top",
      facts: {
        sport: "basketball",
        teams: "stacked",
        shared: [{ at: "right", width: 0.6, has: ["storylines", "coach", "last", "next", "results"] }],
        bar: ["record", "league", "coach"],
        parts: [group(0, 0, null, ["START"], 5, 1), group(1, 0, null, ["BENCH"], 8, 1), part("backups", 2, 0, { title: "Also dressed" }), part("stats", 3, 0)],
        player: { shape: "row", form: "line", at: "beside", stats: ["PTS", "REB", "AST", "FG%", "3P%"], bio: ["height", "year"], notes: 1, last: true },
        look: { number: "plain", name: "condensed", first: "after", shade: true, joined: true },
      },
    },
  ],
  baseball: [
    {
      id: "bs1",
      name: "Scorebook with the field",
      facts: {
        sport: "baseball",
        teams: "beside",
        shared: [],
        bar: ["record", "league", "coach"],
        parts: [
          part("field", 0, 0, { width: 1.2 }),
          group(0, 1, "Starting pitcher", ["PITCH"], 1, 1, {
            shape: "box",
            form: "strip",
            at: "under",
            stats: ["W-L", "ERA", "IP", "K", "BB", "WHIP"],
            width: 1,
          }),
          // Beside the lineup, not over it: twelve storylines and all nine batters both keep their place (Jed, Dec 27).
          group(1, 0, "Lineup", ["LINEUP"], 10, 1, { stats: ["AVG", "HR", "RBI"], at: "before", form: "columns", width: 1.4 }),
          part("storylines", 1, 1),
          part("backups", 3, 0, { title: "Bench" }),
          part("coach", 4, 0),
          part("last", 4, 1),
        ],
        player: { shape: "row", form: "columns", bio: ["position", "hands"], notes: 2, last: true },
        look: { number: "plain", name: "condensed", first: "above", joined: true },
      },
    },
    {
      id: "bs2",
      name: "Roster rows with a wide stat strip",
      facts: {
        sport: "baseball",
        teams: "beside",
        shared: [{ at: "left", has: ["storylines", "matchup", "coach", "stats", "last"] }],
        bar: ["record", "league", "coach"],
        parts: [
          group(0, 0, "Hitters", ["LINEUP"], 10, 1, { stats: ["AVG", "HR", "RBI", "R", "SB", "OBP", "SLG"] }),
          group(1, 0, "Pitchers", ["PITCH"], 3, 1, { stats: ["W-L", "ERA", "IP", "K", "BB", "SV", "WHIP"] }),
          part("backups", 2, 0, { title: "Bench" }),
        ],
        player: { shape: "row", form: "columns", bio: ["position", "hands"], notes: 1, last: true },
        look: { number: "block", name: "condensed", first: "above", joined: true },
      },
    },
    {
      id: "bs3",
      name: "Story rows with highlights",
      facts: {
        sport: "baseball",
        teams: "beside",
        shared: [],
        bar: ["record", "league", "coach"],
        parts: [
          part("stats", 0, 0),
          group(1, 0, "Lineup", ["LINEUP"], 10, 1, { stats: ["AVG", "HR", "RBI"], width: 1.4 }),
          group(1, 0, "Pitchers", ["PITCH"], 2, 1, { stats: ["W-L", "ERA", "K"], width: 1.4 }),
          part("storylines", 1, 1),
          part("backups", 4, 0, { title: "Bench" }),
          part("coach", 5, 0),
          part("last", 5, 1),
        ],
        player: { shape: "row", form: "strip", at: "beside", bio: ["position", "hands", "home"], notes: 2, last: true },
        look: { number: "plain", name: "condensed", tinted: true, first: "before", lines: "team", joined: true, mark: "blue" },
      },
    },
  ],
  ice_hockey: [
    {
      id: "hk1",
      name: "Line chart",
      facts: {
        sport: "ice_hockey",
        teams: "beside",
        shared: [{ at: "left", has: ["storylines", "matchup", "coach", "stats", "last"] }],
        bar: ["record", "league"],
        parts: [
          part("roster", 0, -1),
          group(0, 0, "Line 1", ["LINE1"], 3, 3, { spots: ["LW", "C", "RW"] }),
          group(1, 0, "Line 2", ["LINE2"], 3, 3, { spots: ["LW", "C", "RW"] }),
          group(2, 0, "Line 3", ["LINE3"], 3, 3, { spots: ["LW", "C", "RW"] }),
          group(3, 0, "Line 4", ["LINE4"], 3, 3, { spots: ["LW", "C", "RW"] }),
          group(4, 0, "Defense pairs", ["PAIRS"], 6, 2),
          group(5, 0, "Goalies", ["G"], 2, 2, { stats: ["W-L-T", "GAA", "SV%"] }),
          part("backups", 6, 0, { title: "Extras" }),
        ],
        player: { shape: "box", form: "line", stats: ["G", "A", "PTS", "+/-"], notes: 1, last: true },
        look: { number: "box", name: "condensed", first: "above" },
      },
    },
    {
      id: "hk2",
      name: "Number order, notes on the side",
      facts: {
        sport: "ice_hockey",
        teams: "beside",
        shared: [],
        bar: ["record", "league", "coach"],
        parts: [
          group(0, 0, "Skaters", ["LINE1", "LINE2", "LINE3", "LINE4", "PAIRS"], 18, 2, { byNumber: true, down: true, width: 2.4 }),
          part("storylines", 0, 1, { width: 1 }),
          part("stats", 0, 1),
          part("last", 0, 1),
          part("coach", 0, 1),
          group(1, 0, "Goalies", ["G"], 2, 2, { stats: ["W-L-T", "GAA", "SV%"], form: "line" }),
          part("backups", 2, 0, { title: "Extras" }),
        ],
        player: { shape: "box", form: "line", at: "beside", stats: ["G-A-PTS"], notes: 1, last: true },
        look: { number: "box", name: "condensed", tinted: true, first: "above" },
      },
    },
    {
      id: "hk3",
      name: "Four-across name grid",
      facts: {
        sport: "ice_hockey",
        teams: "beside",
        shared: [],
        bar: ["record", "league", "coach"],
        parts: [
          part("stats", 0, 0),
          part("storylines", 1, 0),
          group(2, 0, null, ["ALL"], 16, 4, { byNumber: true }),
          part("backups", 3, 0, { title: "Also dressed" }),
          part("coach", 4, 0),
          part("last", 4, 1),
        ],
        player: { shape: "box", form: "line", stats: ["G", "A", "PTS", "+/-"], bio: ["position", "year", "home"], notes: 1 },
        look: { number: "plain", name: "condensed", tinted: true, first: "with" },
      },
    },
  ],
  volleyball: [
    {
      id: "vb1",
      name: "Grouped by role",
      facts: {
        sport: "volleyball",
        teams: "beside",
        shared: [{ at: "left", has: ["storylines", "matchup", "coach", "stats", "last"] }],
        bar: ["record", "league", "coach"],
        parts: [
          group(0, 0, "Hitters and middles", ["OH", "MB", "OPP"], 5, 1),
          group(1, 0, "Setters", ["S"], 1, 1, { stats: ["A/S", "D/S", "ACE", "B/S", "K/S"] }),
          group(2, 0, "Libero", ["L", "DS"], 1, 1, { stats: ["D/S", "RCV", "ACE", "A/S"] }),
          part("backups", 3, 0, { title: "Bench" }),
        ],
        player: {
          shape: "row",
          form: "strip",
          at: "beside",
          stats: ["K/S", "HIT%", "B/S", "D/S", "ACE"],
          bio: ["position", "year", "height", "home"],
          notes: 2,
          last: true,
        },
        look: { number: "block", name: "wide", first: "above", joined: true },
      },
    },
    {
      id: "vb2",
      name: "Two rosters side by side",
      facts: {
        sport: "volleyball",
        teams: "beside",
        shared: [{ at: "middle", has: ["storylines", "matchup", "coach", "stats", "last", "next"] }],
        bar: ["record", "league"],
        parts: [group(0, 0, null, ["ALL"], 14, 1, { byNumber: true }), part("backups", 1, 0, { title: "Bench" })],
        player: { shape: "row", form: "strip", at: "under", stats: ["K/S", "D/S", "B/S", "ACE"], bio: ["height", "year", "position"], notes: 1, last: true },
        look: { number: "plain", name: "condensed", first: "with", lines: "team", joined: true },
      },
    },
    {
      id: "vb3",
      name: "Starting rotation",
      facts: {
        sport: "volleyball",
        teams: "beside",
        shared: [{ at: "left", has: ["storylines", "matchup", "coach", "stats", "last"] }],
        bar: ["record", "league", "coach"],
        parts: [
          group(0, 0, "Starters", ["SIX"], 6, 3),
          group(1, 0, "Libero", ["L"], 1, 1, { stats: ["D/S", "RCV", "ACE", "A/S"], width: 1.6 }),
          group(1, 1, "Bench", ["BENCH"], 3, 3, { width: 3 }),
          part("backups", 2, 0, { title: "Also dressed" }),
        ],
        player: { shape: "box", form: "strip", stats: ["K/S", "HIT%", "B/S", "D/S", "ACE"], bio: ["position", "year", "height", "home"], notes: 3, last: true },
        look: { number: "plain", name: "condensed", first: "above" },
      },
    },
  ],
};

export const ALL_PRESETS: Preset[] = Object.values(PRESETS).flat();
