// =============================================================================
// The board's data (docs/DESIGN_HANDOFF.md, GameBoard and LBox).
//
// Everything a box shows is worked out when the game is built and kept in the
// game snapshot, so nothing is formatted while a game is being called.
// =============================================================================

/** Home or away, as the rest of the app says it. */
export type Side = "H" | "A";

/** A pronunciation split around its stressed syllable: "kass-teh-" "YAH" "-no". */
export interface Pron {
  before: string;
  stressed: string;
  after: string;
}

/** One player as the board draws them. Plain strings only. */
export interface BoardPlayer {
  /** Which player this is, the same on the board and in the speech engine (boardKey). */
  key: string;
  side: Side;
  /** The jersey as printed, so "0" and "00" stay different. "–" when the roster had none. */
  no: string;
  first: string;
  last: string;
  /** Only when a source gave one or the announcer typed one. Never invented. */
  pron: Pron | null;
  /** The position as the roster printed it: "RB", "WR/DB". */
  pos: string;
  /** "RB · Sr · 5-10 · 185", with the missing parts left out. */
  meta: string;
  /** Up to three stat lines, written the way they are said. */
  lines: string[];
  /** The scoring numbers, one line, or "" when there are none. */
  scoring: string;
  /** Everything the announcer noted about the player. The first one is the red tag on an open box. */
  facts: string[];
  /** How often the player is named in a game, from season stats. Decides who starts when no starter is marked. */
  priority: number;
  /** Marked as a starter on the roster. Not saved yet (build phase 7), so false for now. */
  starter: boolean;
  /** False when the announcer turned spotting off for this player: his box only opens by tap. */
  spotted: boolean;
}

export interface BoardTeam {
  side: Side;
  name: string;
  /** The team's own colour, as data. Null means none was saved. */
  color: string | null;
}

export type FootballTemplate = "F1" | "F2" | "F3";
export type CourtTemplate = "B1" | "B2" | "B3";
export type TemplateId = FootballTemplate | CourtTemplate;

/** What an open box shows for each seat (docs/DESIGN_HANDOFF.md, Settings, Seat). */
export type Seat = "pa" | "pbp" | "color";

/** Where a box's open overlay grows: down or up, then right or left. Always toward the middle of the board. */
export type OverlayDir = "dr" | "dl" | "ur" | "ul";

/** One box in a grid. */
export interface BoardCell {
  key: string;
  dir: OverlayDir;
  /** Formation boards (F2) place each box on a row and column, counted from 1. */
  row?: number;
  col?: number;
}

/** A small chip under the grid: a backup or a specialist. */
export interface BoardChip {
  key: string;
  /** "K", "LS": shown before the name. Empty for a plain backup. */
  role: string;
  dir: OverlayDir;
}

export interface BoardGrid {
  cols: number;
  /** Number-order boards put the position in front of the name. */
  showPos: boolean;
  cells: BoardCell[];
}

/** One team's part of the board: football's offense or defense, or a whole court team. */
export interface BoardHalf {
  side: Side;
  /** "OFFENSE", "DEFENSE", "HOME", "AWAY". */
  label: string;
  /** Football: this half has the ball. */
  ball: boolean;
  grids: BoardGrid[];
  bench: BoardChip[];
  benchLabel: string;
}

/**
 * Every box for one state of the board. Football has two layers, one for each
 * team having the ball, and both are drawn before the game starts: a flip only
 * shows one and hides the other. Every other sport has one layer, "all".
 */
export interface BoardLayer {
  poss: Side | "all";
  halves: BoardHalf[];
}

export interface BoardLayout {
  /** Football stacks its halves; court sports sit side by side. */
  direction: "column" | "row";
  layers: BoardLayer[];
  canFlip: boolean;
  /** Players marked with a filled number block. */
  starters: ReadonlySet<string>;
}

/** One pinned storyline in the board's rail. The storyline engine arrives in build phase 8. */
export interface BoardStory {
  id: string;
  /** Which team it is about, or the game itself. The rail groups by this. */
  about: Side | "game";
  /** The player it is about, when it is about one: his row lights up when his box is the newest. */
  playerKey: string | null;
  /** Eight words at most. */
  headline: string;
  detail: string;
  /** The full sentence, for the Notes tab. */
  sentence: string;
  /** Where the fact came from: "Harbor Prep stats, Nov 29", or "Your note". */
  source: string;
}

/** One name in practice mode's list, and whose box it opens. */
export interface PracticeName {
  /** The board key of the player whose box this name opens. */
  key: string;
  name: string;
}
