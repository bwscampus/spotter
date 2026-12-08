import { APP_NAME } from "@/lib/brand";
import { CREATE_GAME_PATH } from "@/lib/nav";
import { MISSED_SHOWN, playerName, reasonLine, SAID_SHOWN, type RecapView } from "@/lib/recap/view";
import { recapHref, testBoardHref } from "@/lib/startGame";
import { gameDayEmail, type EmailBlock, type FooterLine } from "./layout";

// =============================================================================
// The three game-day emails (SPEC, Emails; Jed, Dec 6): the day before, about
// 90 minutes before the first game of the day, and the recap the next morning.
// Games on the same day share one email (Jed: "Combine by day"). Each names the
// real games by their schools, in the game's own time zone, and has one button.
// Plain functions: the words are tested and shown in the styleguide without
// sending anything.
// =============================================================================

/** A scheduled game as the emails name it. */
export interface EmailGame {
  id: string;
  /** The schools: "Ashford Glen", not "Ashford Glen Falcons" (Jed, Dec 6). */
  home: string;
  away: string;
  neutral: boolean;
  startsAt: Date;
  /** The time zone the game was scheduled in ("America/Chicago"). */
  timeZone: string;
}

/** Which switch an email answers to: Profile, Notifications (and one click in the email). */
export type EmailKind = "reminders" | "recaps" | "tips";

export interface EmailLinks {
  /** The site's own address (APP_URL). */
  appUrl: string;
  /** This person's one-click link that turns this kind of email off. */
  unsubscribe: string;
  /** Replies reach a real inbox (EMAIL_REPLY_TO is set). */
  replies: boolean;
}

export const at = (appUrl: string, path: string) => new URL(path, appUrl).toString();

/** "Kettle Creek at Ashford Glen", or "Ashford Glen vs. Kettle Creek" at a neutral site, like Games. */
export function gameName(game: Pick<EmailGame, "home" | "away" | "neutral">): string {
  return game.neutral ? `${game.home} vs. ${game.away}` : `${game.away} at ${game.home}`;
}

/** "Friday", in the game's time zone. */
export function dayName(game: Pick<EmailGame, "startsAt" | "timeZone">): string {
  return game.startsAt.toLocaleDateString("en-US", { weekday: "long", timeZone: game.timeZone });
}

/** "7:00 PM", in the game's time zone. */
export function timeOf(game: Pick<EmailGame, "startsAt" | "timeZone">): string {
  return game.startsAt.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit", timeZone: game.timeZone });
}

/** "Tonight" from 5 PM on, "Today" before. */
function todayWord(game: Pick<EmailGame, "startsAt" | "timeZone">): string {
  const hour = Number(game.startsAt.toLocaleTimeString("en-US", { hour: "numeric", hourCycle: "h23", timeZone: game.timeZone }));
  return hour >= 17 ? "Tonight" : "Today";
}

const byStart = (a: EmailGame, b: EmailGame) => a.startsAt.getTime() - b.startsAt.getTime();

const WHY: Record<EmailKind, { because: string; off: string }> = {
  reminders: { because: "You get this because game-day reminder emails are on.", off: "Turn off reminder emails" },
  recaps: { because: "You get this because recap emails are on.", off: "Turn off recap emails" },
  tips: { because: "You get this because tips and season news are on.", off: "Turn off tips" },
};

/** Why the email came, and one click to stop that kind. Tips also carry the mailing address (CAN-SPAM). */
export function footerFor(kind: EmailKind, links: EmailLinks, mailingAddress?: string): FooterLine[] {
  const lines: FooterLine[] = [];
  if (links.replies) lines.push({ text: "Questions? Reply to this email." });
  lines.push({ text: WHY[kind].because, link: { text: WHY[kind].off, url: links.unsubscribe } });
  if (kind === "tips" && mailingAddress) lines.push({ text: `${APP_NAME}, ${mailingAddress}` });
  return lines;
}

/** The day before (SPEC: "Your board for Friday vs. Central is ready."), 9 AM in the game's time zone. */
export function dayBeforeEmail(games: readonly EmailGame[], links: EmailLinks) {
  const sorted = [...games].sort(byStart);
  const [first] = sorted;
  const day = dayName(first);
  if (sorted.length === 1) {
    return gameDayEmail({
      subject: `Your board for ${day}, ${gameName(first)}, is ready`,
      preview: `${gameName(first)}, ${day} at ${timeOf(first)}.`,
      blocks: [
        { kind: "text", text: `${gameName(first)}, ${day} at ${timeOf(first)}.` },
        { kind: "text", text: "Your board is ready. Have a look before the game." },
        { kind: "text", text: "We'll remind you again about 90 minutes before it starts.", quiet: true },
      ],
      button: { text: "See your board", url: at(links.appUrl, `/games/${encodeURIComponent(first.id)}/test-board`) },
      footer: footerFor("reminders", links),
    });
  }
  return gameDayEmail({
    subject: `Your boards for ${day} are ready: ${sorted.length} games`,
    preview: sorted.map((game) => `${gameName(game)} at ${timeOf(game)}`).join(", "),
    blocks: [
      { kind: "text", text: `Your boards for ${day} are ready. Have a look before the games.` },
      { kind: "rows", rows: sorted.map((game) => ({ main: gameName(game), end: timeOf(game) })) },
      { kind: "text", text: "We'll remind you again about 90 minutes before the first one.", quiet: true },
    ],
    button: { text: "See your games", url: at(links.appUrl, "/games") },
    footer: footerFor("reminders", links),
  });
}

/** About 90 minutes before the day's first game (SPEC, Emails; Jed, Dec 6: the mic check is gone, the button opens the board). */
/** `board` is where "Open your board" goes: the test board, or a booth partner's own board (Jed, Dec 6). */
export function preGameEmail(games: readonly EmailGame[], links: EmailLinks, board: (gameId: string) => string = testBoardHref) {
  const sorted = [...games].sort(byStart);
  const [first] = sorted;
  const when = todayWord(first);
  const blocks: EmailBlock[] =
    sorted.length === 1
      ? [{ kind: "text", text: `${gameName(first)} starts at ${timeOf(first)}.` }]
      : [
          { kind: "text", text: `${sorted.length} games ${when.toLowerCase()}. The first starts at ${timeOf(first)}.` },
          { kind: "rows", rows: sorted.map((game) => ({ main: gameName(game), end: timeOf(game) })) },
        ];
  blocks.push({ kind: "text", text: `When you get to the press box, open ${APP_NAME} on your laptop and turn on your mic.` });
  return gameDayEmail({
    subject: sorted.length === 1 ? `${when}, ${gameName(first)}` : `${when}, ${sorted.length} games: the first at ${timeOf(first)}`,
    preview: `When you get to the press box, open ${APP_NAME} on your laptop and turn on your mic.`,
    blocks,
    button: { text: "Open your board", url: at(links.appUrl, board(first.id)) },
    footer: footerFor("reminders", links),
  });
}

/** One ended game for the recap email: how it's named, and its recap (lib/server/repo/recap.ts). */
export interface RecapEntry {
  game: EmailGame;
  view: RecapView;
}

/** "Kettle Creek 51, Ashford Glen 58", in the order the game is named, or the name alone with no score. */
function scoreLine({ game, view }: RecapEntry): string {
  const [first, second] = game.neutral ? [game.home, game.away] : [game.away, game.home];
  const [a, b] = view.teams;
  return a.score !== null && b.score !== null ? `${first} ${a.score}, ${second} ${b.score}` : gameName(game);
}

const tiles = (count: number) => `${count} ${count === 1 ? "tile" : "tiles"} shown.`;

function recapBlocks(entry: RecapEntry, appUrl: string, several: boolean): EmailBlock[] {
  const { view } = entry;
  const blocks: EmailBlock[] = [
    { kind: several ? "heading" : "text", text: scoreLine(entry) },
    { kind: "text", text: tiles(view.tiles) },
  ];

  blocks.push({ kind: "heading", text: "Names said most" });
  if (view.said.length > 0)
    blocks.push({
      kind: "rows",
      rows: view.said.slice(0, SAID_SHOWN).map((row) => ({ main: playerName(row.player), note: row.player.team, end: String(row.count) })),
    });
  else blocks.push({ kind: "text", text: "No names heard this game.", quiet: true });

  blocks.push({ kind: "heading", text: "Missed or unsure" });
  if (view.missed.length > 0) {
    blocks.push({
      kind: "rows",
      rows: view.missed.slice(0, MISSED_SHOWN).map((row) => ({ main: playerName(row.player), note: row.player.team, end: reasonLine(row) })),
    });
    const more = view.missed.length - MISSED_SHOWN;
    if (more > 0) blocks.push({ kind: "text", text: `And ${more} more on the recap page.`, quiet: true });
    blocks.push({ kind: "link", text: "Fix pronunciations on the recap page", url: at(appUrl, recapHref(view.gameId)) });
  } else {
    blocks.push({ kind: "text", text: "No missed names.", quiet: true });
  }
  return blocks;
}

/** The morning after (SPEC: "the recap with a Set up your next game button"), 8 AM in the game's time zone. */
export function recapEmail(entries: readonly RecapEntry[], links: EmailLinks) {
  const sorted = [...entries].sort((a, b) => byStart(a.game, b.game));
  const [first] = sorted;
  const several = sorted.length > 1;
  return gameDayEmail({
    subject: several ? `Your recaps from ${dayName(first.game)}: ${sorted.length} games` : `Your recap: ${gameName(first.game)}`,
    preview: several ? sorted.map((entry) => scoreLine(entry)).join(". ") : `${scoreLine(first)}. ${tiles(first.view.tiles)}`,
    blocks: sorted.flatMap((entry) => recapBlocks(entry, links.appUrl, several)),
    button: { text: "Set up your next game", url: at(links.appUrl, CREATE_GAME_PATH) },
    footer: footerFor("recaps", links),
  });
}
