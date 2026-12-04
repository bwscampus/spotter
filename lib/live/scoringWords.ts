// =============================================================================
// Scoring words (Jed, Dec 3): a scoring word just before a name ("Bucket,
// Tuipulotu!") opens that player with their scoring stats first. Nothing else
// changes: the word never opens a tile by itself and never changes who opens.
// It only flips the tile's data-scoring, and CSS moves the marked stats first.
//
// The words are read from what Deepgram sends (numerals on, no punctuation),
// so "three" arrives as "3" and "number twenty-three" as "number 23".
// =============================================================================

type SportWords = {
  /** Words or phrases (lower case, single spaces) that mean a score just happened. */
  words: string[];
  /** Is this stat label (as statCells writes it: "PPG", "3P%", "Rush TD") a scoring stat? */
  stat: (label: string) => boolean;
};

const lastWord = (label: string) => label.toUpperCase().split(/\s+/).pop() ?? "";
const oneOf = (...labels: string[]) => {
  const set = new Set(labels);
  return (label: string) => set.has(lastWord(label));
};

const BASKETBALL: SportWords = {
  words: ["scores", "bucket", "layup", "lay up", "dunk", "jumper", "three", "3", "and one", "and 1", "free throw", "free throws", "putback", "put back"],
  stat: (label) => /^(PTS|PPG|POINTS|FG|FGM|FGA|FG%|3P|3PM|3PA|3P%|3PT|3PTM|3PTA|3PT%|FT|FTM|FTA|FT%)$/.test(lastWord(label)),
};

const SPORTS: Record<string, SportWords> = {
  basketball: BASKETBALL,
  football: {
    words: ["touchdown", "field goal", "scores"],
    stat: (label) => /(^|\s)(TD|TDS|YDS|YARDS|YPG|YDS\/G)$/.test(label.toUpperCase()),
  },
  volleyball: {
    words: ["kill", "ace", "block"],
    stat: oneOf("K", "KILLS", "KPS", "K/S", "SA", "ACE", "ACES", "BLK", "BLOCKS", "TB", "BS"),
  },
  baseball: { words: ["home run", "homer", "rbi", "scores"], stat: oneOf("HR", "RBI", "AVG", "BA") },
  softball: { words: ["home run", "homer", "rbi", "scores"], stat: oneOf("HR", "RBI", "AVG", "BA") },
  ice_hockey: { words: ["goal", "scores"], stat: oneOf("G", "GOALS", "A", "ASSISTS", "PTS", "P", "POINTS") },
};

/** Is this stat one a scoring word puts first, for this sport? */
export function isScoringStat(sport: string, label: string): boolean {
  return SPORTS[sport]?.stat(label) ?? false;
}

/** Words before "3"/"three" that make it a count or a score, not a shot ("tied at 3", "number 3", "up 3"). */
const NOT_A_SHOT = new Set(["number", "no", "#", "at", "to", "by", "of", "up", "down", "the", "a", "is", "was", "its", "it's", "for", "from", "with", "and"]);
const isNumber = (word: string) => /^\d+$/.test(word);

/** How many words before a name a scoring word may sit ("Three, Isaiah Carter": the first name sits between). */
const REACH = 2;

const clean = (word: string) => word.toLowerCase().replace(/[^a-z0-9#']/g, "");

/**
 * Was a scoring word said just before the name that starts at `nameAt` in
 * `words` (Deepgram's words, in order)? Looks back at most REACH words, plus
 * a first name between the word and the surname when `skip` says so.
 */
export function scoringBefore(words: readonly string[], nameAt: number, sport: string, skip = 0): boolean {
  const list = SPORTS[sport]?.words;
  if (!list || nameAt <= 0) return false;
  const said = words.map(clean);
  const end = nameAt - skip;
  for (const phrase of list) {
    const parts = phrase.split(" ");
    for (let gap = 0; gap < REACH; gap++) {
      const last = end - 1 - gap;
      const first = last - parts.length + 1;
      if (first < 0) continue;
      if (!parts.every((part, i) => said[first + i] === part)) continue;
      if ((phrase === "3" || phrase === "three") && first > 0) {
        const before = said[first - 1];
        if (NOT_A_SHOT.has(before) || isNumber(before)) continue;
      }
      return true;
    }
  }
  return false;
}
