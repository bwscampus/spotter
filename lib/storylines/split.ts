import { MAX_HEADLINE_WORDS } from "./types";

// =============================================================================
// An uploaded storyline longer than a headline (Jed, Dec 4: "Split it, file's
// words"): its first 8 words or fewer, cut at a natural break, are the
// headline, and the rest is the support line. No word is changed, added or
// dropped; only the punctuation at the cut goes.
// =============================================================================

/** Words a phrase can start with: a cut before one reads as a break. */
const STARTS = new Set(["and", "but", "after", "with", "since", "while", "when", "before", "despite", "including", "for", "in", "on", "as", "who", "which", "to"]);
/** A word that ends in a period without ending a sentence. */
const ABBREVIATIONS = new Set(["vs.", "v.", "st.", "jr.", "sr.", "mt.", "no.", "dr.", "ft.", "pts.", "yds.", "mr.", "ms.", "mrs.", "u.s."]);
/** The fewest words a headline is cut to at a break; below this, 8 words. */
const MIN_HEADLINE = 2;

export function splitStoryline(text: string): { headline: string; support: string } {
  const words = text.replace(/\s+/g, " ").trim().split(" ").filter(Boolean);
  if (words.length <= MAX_HEADLINE_WORDS) return { headline: words.join(" "), support: "" };
  // A cut at punctuation first, then before a word that starts a phrase, then at 8 words.
  const ends = (word: string) => /[,;:!?)\u2013\u2014-]$/.test(word) || (word.endsWith(".") && !ABBREVIATIONS.has(word.toLowerCase()) && !/^[A-Z]\.$/.test(word));
  const punctuation = (k: number) => ends(words[k - 1]) || /^[\u2013\u2014-]$/.test(words[k]);
  const phrase = (k: number) => STARTS.has(words[k].toLowerCase());
  const breaks = (test: (k: number) => boolean) => {
    for (let k = MAX_HEADLINE_WORDS; k >= MIN_HEADLINE; k--) if (test(k)) return k;
    return null;
  };
  const cut = breaks(punctuation) ?? breaks(phrase) ?? MAX_HEADLINE_WORDS;
  let rest = words.slice(cut);
  // A dash between the two halves belongs to neither.
  if (rest[0] && /^[–—-]$/.test(rest[0])) rest = rest.slice(1);
  return {
    headline: words
      .slice(0, cut)
      .join(" ")
      .replace(/[\s,;:–—-]+$/, ""),
    support: rest.join(" "),
  };
}
