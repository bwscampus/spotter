// =============================================================================
// What a practice call should gray (Jed, Jan 1). Each line of a call that says
// a stat, a fact or a storyline, in order, with the items it means. Anything
// else that goes gray, or goes gray before its line, is a wrong gray, and any
// wrong gray fails (e2e/voice.spec.ts).
//
// Items are written as the board shows them: "Hargrove season pts", or a
// storyline's or a fact's first words.
// =============================================================================

export interface Said {
  /** The line, for a readable failure. */
  line: string;
  /** What it grays. */
  grays: string[];
}

const HARGROVE = ["Tyson Hargrove season pts", "Hargrove leads the Comets at 22.0 points", "Leads the league at 22.0 points a game"];

/** The one season number the Dec 3 call says: "the league's leading scorer at twenty-two a game". */
const PRACTICE: Said[] = [{ line: "the league's leading scorer at twenty-two a game, senior Tyson Hargrove", grays: HARGROVE }];

export const GRAY_CALLS: Record<string, Said[]> = {
  clean: PRACTICE,
  crowd: PRACTICE,
  silences: PRACTICE,
  // e2e/fixtures/stats-call.txt: its other lines are traps.
  stats: [
    { line: "The Falcons have won nine straight at home", grays: ["Won 9 straight at home"] },
    { line: "Hargrove is averaging twenty-two points a game this season", grays: HARGROVE },
    { line: "Pruitt needs just twelve points to get to one thousand for his career", grays: ["Pruitt is 12 points from 1,000"] },
    { line: "He's pulling down nine and a half rebounds a game", grays: ["Siosaia Tuipulotu season reb", "Tuipulotu leads the Comets at 9.5 rebounds"] },
    {
      line: "Nguyen leads the Comets with five point five assists per game",
      grays: ["Bao Nguyen season ast", "Nguyen leads the Comets at 5.5 assists", "22 assists, 5.5 a game"],
    },
    { line: "Przybylski has three double-doubles in four games", grays: ["Three double-doubles in four games"] },
    { line: "The Comets are scoring seventy-seven points a game", grays: ["away PPG"] },
    { line: "the Falcons are giving up just sixty a night", grays: ["home Allowed"] },
    { line: "Blankenship is averaging two point three blocks a game", grays: ["Xavier Blankenship season blk", "Blankenship leads the Falcons at 2.3 blocks"] },
    { line: "Radovanovic was born in Belgrade, and moved here in eighth grade", grays: ["Born in Belgrade"] },
    { line: "Pruitt is averaging nineteen a game on the year", grays: ["Jaylen Pruitt season pts", "Pruitt leads the Falcons at 19.0 points"] },
  ],
};

export interface GrayScore {
  /** Lines whose main item went gray. */
  caught: number;
  total: number;
  missed: string[];
  /** Grays no line said, or that came before their line. */
  wrong: string[];
}

/** Lines up what went gray, in order, with what was said. An item that was never on screen can't be seen going gray, so a line counts when any of its items did. */
export function scoreGrays(said: readonly Said[], grayed: readonly string[]): GrayScore {
  const lineOf = (item: string) => said.findIndex((line) => line.grays.some((words) => item.toLowerCase().startsWith(words.toLowerCase())));
  const wrong: string[] = [];
  const heard = new Set<number>();
  let last = 0;
  for (const item of grayed) {
    const line = lineOf(item);
    if (line < 0) wrong.push(item);
    // Out of order: something before its line set it off.
    else if (line < last && !heard.has(line)) heard.add(line);
    else {
      const skipped = said.slice(last, line).findIndex((_, i) => !heard.has(last + i));
      if (skipped >= 0 && grayed.slice(grayed.indexOf(item) + 1).some((later) => lineOf(later) === last + skipped)) wrong.push(`${item} (too early)`);
      heard.add(line);
      last = Math.max(last, line);
    }
  }
  return { caught: heard.size, total: said.length, missed: said.filter((_, i) => !heard.has(i)).map((s) => s.line), wrong };
}
