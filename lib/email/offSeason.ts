import { APP_NAME } from "@/lib/brand";
import { CREATE_GAME_PATH } from "@/lib/nav";
import type { SportCode } from "@/lib/onboarding";
import { at, footerFor, type EmailLinks } from "./gameEmails";
import { gameDayEmail } from "./layout";

// =============================================================================
// Between seasons (SPEC, Emails: "at most one email a month, plus one when the
// season is about to start"; Jed, Dec 6): six short tips, one a month at most,
// in order, and a "season starts in two weeks" email per sport. Both answer to
// the "Tips and season news" switch, and carry the mailing address in their
// footer (they're marketing, not about a game the person scheduled).
// =============================================================================

export interface Tip {
  subject: string;
  lines: string[];
  button: { text: string; path: string };
}

/** Each about something StatCast really does. Sent in this order, one a month at most. */
export const TIPS: readonly Tip[] = [
  {
    subject: "Tip: teach StatCast a hard name",
    lines: [
      "On a team's page, type how you say a name, with the stressed syllable in capitals: mar-TEE-nez.",
      "It shows on the player's tile, and StatCast listens for it too.",
    ],
    button: { text: "Open your teams", path: "/teams" },
  },
  {
    subject: "Tip: try your board before the game",
    lines: [
      "Before a game, open Games and press Test board. It shows that game's board and listens to your mic, without starting the game.",
      "Say a few names and watch their tiles open, so a muted or wrong mic turns up before tip-off, not during the game.",
    ],
    button: { text: "Open Games", path: "/games" },
  },
  {
    subject: "Tip: close a tile without the mouse",
    lines: ["On the live board, Esc or X closes the newest tile, and 2 or 3 close the ones before it.", "Your hands stay free for the call."],
    button: { text: "Open Games", path: "/games" },
  },
  {
    subject: "Tip: pin the storylines you want on the board",
    lines: [
      "When you set up a game, StatCast finds storylines in your uploads: streaks, milestones and season highs.",
      "Pin the ones you want on the board, hide the rest, or write your own.",
    ],
    button: { text: "Set up a game", path: CREATE_GAME_PATH },
  },
  {
    subject: "Tip: Night booth for a dark press box",
    lines: ["Night booth makes StatCast dimmer and warmer, easier on your eyes in a dark booth.", "Turn it on in your profile, under Personalization."],
    button: { text: `Open ${APP_NAME}`, path: "/home" },
  },
  {
    subject: "Tip: give your partner their own mic",
    lines: ["Your booth partner can have their own board and mic, free.", "Press Invite on a scheduled game, then text or email them the link."],
    button: { text: "Open Games", path: "/games" },
  },
];

export function tipEmail(index: number, links: EmailLinks, mailingAddress?: string) {
  const tip = TIPS[index];
  return gameDayEmail({
    subject: tip.subject,
    preview: tip.lines[0],
    blocks: tip.lines.map((text) => ({ kind: "text" as const, text })),
    button: { text: tip.button.text, url: at(links.appUrl, tip.button.path) },
    footer: footerFor("tips", links, mailingAddress),
  });
}

/** A sport's usual first games in US high schools, and what its first moment is called. */
export interface SeasonStart {
  sport: SportCode;
  label: string;
  /** 1 to 12. */
  month: number;
  day: number;
  /** "tip-off", "kickoff": the words for the first game's start. */
  firstWord: string;
}

/**
 * When each sport's season usually starts (my draft for Jed to correct, Dec 6).
 * Only the sports StatCast calls today. The email goes SEASON_NOTICE_DAYS before.
 */
export const SEASON_STARTS: readonly SeasonStart[] = [
  { sport: "baseball", label: "Baseball", month: 3, day: 9, firstWord: "first pitch" },
  { sport: "volleyball", label: "Volleyball", month: 8, day: 18, firstWord: "the first serve" },
  { sport: "football", label: "Football", month: 8, day: 21, firstWord: "kickoff" },
  { sport: "ice_hockey", label: "Ice hockey", month: 11, day: 17, firstWord: "puck drop" },
  { sport: "basketball", label: "Basketball", month: 11, day: 24, firstWord: "tip-off" },
];

export const SEASON_NOTICE_DAYS = 14;

export function seasonStartEmail(season: SeasonStart, links: EmailLinks, mailingAddress?: string) {
  return gameDayEmail({
    subject: `${season.label} season starts in two weeks`,
    preview: `Upload your teams now, and your first board is ready before ${season.firstWord}.`,
    blocks: [
      { kind: "text", text: `${season.label} season is about two weeks away.` },
      { kind: "text", text: `Upload your teams now, and your first board will be ready before ${season.firstWord}.` },
    ],
    button: { text: "Upload a team", url: at(links.appUrl, "/teams") },
    footer: footerFor("tips", links, mailingAddress),
  });
}
