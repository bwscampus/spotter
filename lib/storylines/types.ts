// =============================================================================
// Storylines (Phase 5, Jed, Dec 4): facts worked out in code from the teams'
// uploads, never written by AI and never from the web. Each has a headline of
// 8 words or fewer, one support line, who it's about, and the upload it came
// from. The announcer pins, hides, edits, adds and orders them on Create Game;
// the live screen shows the pinned ones, each team's on a board of its own.
// =============================================================================

/** What kind of fact it is, in the order a new game's list starts in (Jed's earlier answer: milestones and streaks first). */
export const STORY_KINDS = ["milestone", "streak", "uploaded", "leader", "meeting", "shared", "form", "high", "yours"] as const;
export type StoryKind = (typeof STORY_KINDS)[number];

/** The kind as Create Game names it. */
export const KIND_LABELS: Record<StoryKind, string> = {
  milestone: "Milestone",
  streak: "Streak",
  uploaded: "From the upload",
  leader: "Leader",
  meeting: "Meeting",
  shared: "Shared opponent",
  form: "Form",
  high: "Season high",
  yours: "Your note",
};

/** A headline of this many words at most (Jed). */
export const MAX_HEADLINE_WORDS = 8;
/** At most this many pinned for each team (Jed, Dec 27: a storyline board per team that holds 10 or more). A new game's boards start full. */
export const PINNED_PER_TEAM = 12;
/** A support line's length, as the team page's storylines (0050). */
export const MAX_SUPPORT_CHARS = 120;

export type StorySide = "home" | "away";

/** Words as a headline counts them: anything between spaces. */
export const wordsIn = (text: string): number => text.trim().split(/\s+/).filter(Boolean).length;

/** One way of telling a storyline: about both teams, each side tells it its own way. */
export interface StoryText {
  headline: string;
  support: string;
}

export interface Storyline extends StoryText {
  /** Stable for the same fact across uploads, so a pin, hide or edit stays with it. */
  key: string;
  kind: StoryKind;
  /** The team it's about, or "both" (an earlier meeting, a shared opponent). */
  side: StorySide | "both";
  /** The player it's about (roster_players.id, renewed on every roster save, so filled in when read), or null for a team. */
  playerId: string | null;
  /** The same player across saves (public.roster_player_identity: surname and number), or null. */
  who: string | null;
  /** Who it's about, as Create Game shows it: "Jaylen Pruitt, Falcons", "Comets", "Both teams". */
  about: string;
  /** About both teams: each side's own telling (the headline and support above are the home side's). */
  sides?: Record<StorySide, StoryText>;
  /** Where it came from: "Falcons stats, uploaded Nov 28", or "Your note". */
  source: string;
}

/** The announcer's choices for one game. Null until they make one: the list's own order, each team's top 12 pinned. */
export interface StorylineSetup {
  /** Every key in the announcer's order (keys not here follow, in the list's own order). */
  order: string[];
  pinned: string[];
  hidden: string[];
  /** Their own wording of a storyline. */
  edits: Record<string, StoryText>;
  /** Storylines they wrote themselves ("Your note"). */
  added: Storyline[];
}

/** Someone a storyline can be about, for Create Game's "Add your own". */
export interface StoryAbout {
  value: string;
  label: string;
  side: StorySide | "both";
  playerId: string | null;
  /** The player's identity across saves (Storyline.who), or null. */
  who: string | null;
}

/** One storyline on the live screen: the headline, and the player whose name lights it. */
export interface LiveStory {
  key: string;
  headline: string;
  /** The short line under it; "" when there's none. */
  support?: string;
  playerId: string | null;
}

/** One storyline on the live screen, told once however many teams it's about (Jed, Dec 22). */
export interface RailStory extends LiveStory {
  side: StorySide | "both";
}

/** Whose storyline board it goes on. One about both teams goes on the home team's: its words are the home side's telling. */
export const boardOf = (story: { side: StorySide | "both" }): StorySide => (story.side === "away" ? "away" : "home");

/** One team's storyline board, in the announcer's order. */
export const storiesOn = <T extends { side: StorySide | "both" }>(stories: readonly T[], side: StorySide): T[] => stories.filter((s) => boardOf(s) === side);
