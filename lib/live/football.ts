// =============================================================================
// Reading a football position (Phase 5, Jed, Dec 3). Real rosters carry no
// depth chart: only a free-text position from the upload ("QB", "WR/DB",
// "Linebacker", ""). This reads it into roles; the prep board's sections
// (./prep/sections.ts) place everyone by them, so no one goes missing.
// =============================================================================

export type FootballGroup = "QB" | "RB" | "WR" | "TE" | "OL" | "DL" | "LB" | "DB" | "K" | "P" | "LS" | "KR" | "PR";
export type FootballUnit = "offense" | "defense" | "special";

/** One thing a player plays: the position group, the label a chart shows ("DE", "C", "FS"), and its unit. */
export type FootballRole = { group: FootballGroup; label: string; unit: FootballUnit };

const UNIT: Record<FootballGroup, FootballUnit> = {
  QB: "offense",
  RB: "offense",
  WR: "offense",
  TE: "offense",
  OL: "offense",
  DL: "defense",
  LB: "defense",
  DB: "defense",
  K: "special",
  P: "special",
  LS: "special",
  KR: "special",
  PR: "special",
};

/** What each spelling means: [group, label]. A word can mean two things (a high-school "Lineman" plays both lines). */
const WORDS: Record<string, [FootballGroup, string][]> = {};
function words(group: FootballGroup, label: string, ...spellings: string[]) {
  for (const s of spellings) (WORDS[s] ??= []).push([group, label]);
}
words("QB", "QB", "QB", "QUARTERBACK");
words("RB", "RB", "RB", "RUNNING BACK", "RUNNINGBACK");
words("RB", "HB", "HB", "HALFBACK", "HALF BACK");
words("RB", "TB", "TB", "TAILBACK");
words("RB", "FB", "FB", "FULLBACK", "FULL BACK");
words("RB", "SB", "SB", "SLOTBACK");
words("RB", "WB", "WB", "WINGBACK");
words("WR", "WR", "WR", "WO", "WIDE RECEIVER", "RECEIVER", "WIDEOUT", "WIDE OUT");
words("WR", "X", "X", "SE", "SPLIT END");
words("WR", "Z", "Z", "FL", "FLANKER");
words("WR", "H", "SL", "SLOT", "SLOT RECEIVER");
words("TE", "TE", "TE", "Y", "TIGHT END", "TIGHTEND");
words("TE", "H", "H", "HBACK", "H BACK");
words("OL", "OL", "OL", "OLINE", "OFFENSIVE LINE", "OFFENSIVE LINEMAN");
words("OL", "T", "T", "OT", "TACKLE", "OFFENSIVE TACKLE");
words("OL", "G", "G", "OG", "GUARD", "OFFENSIVE GUARD");
words("OL", "C", "C", "OC", "CENTER", "CENTRE");
words("OL", "LT", "LT", "LEFT TACKLE");
words("OL", "LG", "LG", "LEFT GUARD");
words("OL", "RG", "RG", "RIGHT GUARD");
words("OL", "RT", "RT", "RIGHT TACKLE");
words("OL", "OL", "LINEMAN", "LINE", "OL DL");
words("DL", "DL", "LINEMAN", "LINE", "OL DL");
words("DL", "DL", "DL", "DLINE", "DEFENSIVE LINE", "DEFENSIVE LINEMAN");
words("DL", "DE", "DE", "EDGE", "DEFENSIVE END");
words("DL", "DT", "DT", "DEFENSIVE TACKLE");
words("DL", "NT", "NT", "NG", "NOSE", "NOSE TACKLE", "NOSE GUARD");
words("LB", "LB", "LB", "LINEBACKER", "BACKER");
words("LB", "OLB", "OLB", "OUTSIDE LINEBACKER");
words("LB", "ILB", "ILB", "INSIDE LINEBACKER");
words("LB", "MLB", "MLB", "MIKE", "MIDDLE LINEBACKER");
words("LB", "WLB", "WLB", "WILL");
words("LB", "SLB", "SLB", "SAM");
// A spotting board's heading: a lineman or a linebacker, and it doesn't say which, so no label is shown.
words("LB", "", "FRONT SEVEN", "FRONT");
words("DB", "DB", "DB", "DEFENSIVE BACK");
words("DB", "DB", "SECONDARY");
words("DB", "CB", "CB", "CORNER", "CORNERBACK");
words("DB", "S", "S", "SAF", "SAFETY", "ROVER");
words("DB", "FS", "FS", "FREE SAFETY");
words("DB", "SS", "SS", "STRONG SAFETY");
words("DB", "NB", "NB", "NICKEL", "NICKELBACK", "NICKEL BACK");
words("K", "K", "K", "PK", "KICKER", "PLACEKICKER", "PLACE KICKER");
words("P", "P", "P", "PUNTER");
words("LS", "LS", "LS", "SNAPPER", "LONG SNAPPER");
words("KR", "KR", "KR", "RET", "RETURNER", "KICK RETURNER");
words("PR", "PR", "PR", "PUNT RETURNER");

/**
 * The roles a free-text position names, in the order written, one per group.
 * "WR/DB" is a receiver and a defensive back; "Outside Linebacker" is an OLB;
 * "ATH", "Athlete" and "" name none.
 */
export function footballRoles(position: string | null | undefined): FootballRole[] {
  const text = (position ?? "")
    .toUpperCase()
    .replace(/\b([OD])[\s.-]+LINE(MAN|MEN)?\b/g, "$1LINE")
    .replace(/\./g, "")
    .replace(/[^A-Z\s]+|\s+AND\s+/g, "/");
  const roles: FootballRole[] = [];
  const add = (found: [FootballGroup, string][]) => {
    for (const [group, label] of found) if (!roles.some((r) => r.group === group)) roles.push({ group, label, unit: UNIT[group] });
  };
  for (const raw of text.split("/")) {
    const part = raw.trim().replace(/\s+/g, " ");
    if (!part) continue;
    const whole = WORDS[part] ?? WORDS[part.replace(/S$/, "")];
    if (whole) add(whole);
    // "WR DB", or a phrase the table doesn't know whole: each word on its own.
    else for (const word of part.split(" ")) if (WORDS[word]) add(WORDS[word]);
  }
  return roles;
}
