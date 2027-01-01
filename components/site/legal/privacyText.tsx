import Link from "next/link";
import { APP_NAME } from "@/lib/brand";
import { EVENTS_KEEP_DAYS, SESSION_DAYS, STALE_DRAFT_DAYS } from "@/lib/legal/keep";
import { LEGAL_LINK, type LegalSection } from "../LegalPage";

// =============================================================================
// The Privacy page's words (Claude's call, Dec 6; Jed delegated). EVERY
// STATEMENT DESCRIBES WHAT THE CODE DOES TODAY: change the code and this file
// in the same pull request. The keep periods come from lib/legal/keep.ts, which
// housekeeping deletes by. A lawyer hasn't read it (SECURITY-GAPS PRIV-1).
// =============================================================================

const years = (days: number) => (days % 365 === 0 ? `${days / 365} years` : `${days} days`);

export const PRIVACY_SHORT: readonly [string, string][] = [
  ["Your voice", "Never recorded or stored. It goes to the speech service only while the mic is on."],
  ["Your files", "Read to build your board, then deleted. We keep the team you save, nothing else."],
  ["Players", "Only what's on the rosters and stats you upload, seen by you and the partners you invite."],
  [
    "Analytics",
    "Codes and counts, in our own database, plus any answer you choose to type to our two short questions. No cookies for it, no ad trackers, nothing sold.",
  ],
  ["Leaving", "Delete my account in your profile deletes everything we keep about you, at once."],
];

export function privacySections(contact: string | null): LegalSection[] {
  const write = contact ? (
    <>
      write to{" "}
      <a href={`mailto:${contact}`} className={LEGAL_LINK}>
        {contact}
      </a>{" "}
      or use the{" "}
      <Link href="/contact" className={LEGAL_LINK}>
        Contact
      </Link>{" "}
      page
    </>
  ) : (
    <>
      use the{" "}
      <Link href="/contact" className={LEGAL_LINK}>
        Contact
      </Link>{" "}
      page
    </>
  );
  return [
    {
      id: "who",
      title: "Who we are",
      body: [
        `${APP_NAME} is a spotting board for sports announcers at thestatcast.com. "We" means the people who run ${APP_NAME}. "You" means the person using it.`,
        <>To ask us anything about your data, {write}.</>,
      ],
    },
    {
      id: "collect",
      title: "What we keep",
      body: ["Only what the product needs to work."],
      list: [
        "Your account: your email address, your name if you give one, and, if you sign in with Google, the account id Google gives us. When the account was made and last signed in. We never have a password: you sign in with Google or with a link we email you.",
        "What you tell us when you start: the sports you call, the kinds of announcing you do, how you heard about us (a choice, and anything you type with it), and your email settings.",
        "Teams you save: school, mascot and color, and for each player their name, number, position, class, height, season stats, how the name is said, and the spellings you teach the board. When a file you upload has them, a player's hometown, which way they bat and throw, the school they came from, earlier seasons' stats and your own notes about them. The team's schedule, coach, storylines and team boxes, such as team stats.",
        "Games you set up: the two teams, the date and time, the board you pick, and after the game its counts: how many tiles opened, and how often each player's name was said. Not what was said.",
        "The boards you upload or design, as a layout: where each box goes and how it looks, with no names or stats in it.",
        "Usage events: which steps you've taken, such as made an account, uploaded a file, started a game, as codes and counts. Never a player's name, a number, a word the mic heard, or anything from a file. Before you sign in, the home page counts a visit with a random number that lives in that browser tab and is gone when the tab closes.",
        "Two optional questions: what was hard after a game, and what you were trying to upload when an upload fails. Only what you choose to type.",
        "A spending record: for each paid step (reading an upload, turning the mic on), when it ran and what it cost us. Not what was in it.",
      ],
    },
    {
      id: "voice",
      title: "Your voice",
      body: [
        `While the mic is on during a game, the audio streams to Deepgram, which turns speech into text. ${APP_NAME} never records or stores audio, and we tell Deepgram not to use it to improve its models. The last names on that game's two rosters go with it as hints, so the names are heard right.`,
        "The text is matched to your players in your own browser. A log of each game (what the mic heard as text, and which tiles opened) stays in that browser, on that laptop. It's sent to us only if you tap Teach on the post-game page, and then only the one spelling you taught.",
      ],
    },
    {
      id: "files",
      title: "Files you upload",
      body: [
        "Rosters, stat sheets, schedules, photos and pasted text are read in memory to find your team's players, stats, games and your notes about them, then dropped. A photo or PDF of an old board on the Your boards page is read only for its layout. We never store the files or their names.",
        "The reading is done by Anthropic's Claude, through OpenRouter, sent only to providers that keep nothing and don't train on it.",
      ],
    },
    {
      id: "share",
      title: "Who else sees it",
      body: ["We don't sell your data or use it for ads. These companies run parts of the service for us:"],
      list: [
        "Railway hosts the website and its database in the United States. Like any web host, it logs each request's address (IP) and page.",
        "Deepgram turns mic audio into text while the mic is on.",
        "OpenRouter, and through it Anthropic's Claude, reads what you upload.",
        "Resend sends our emails: sign-in links, game reminders, the recap email (which names your players and how often they were said), a booth partner invite you send, Contact messages to us, and a daily note to us of who made an account (the time, your name and how you signed up).",
        "Google, if you sign in with Google.",
      ],
    },
    {
      id: "partners",
      title: "Booth partners",
      body: [
        "You can invite up to two announcers into a game. While it's set up or live, each partner's own account can read that game's two rosters and storylines as you saved them. They can't change them, and it ends when the game ends or you remove them.",
        "When a tile opens on one laptop, the other laptops are told which player, as it happens. When you say a storyline, stat or fact that's on your board, they're told which one by a short code, never the words, so it can go gray there too. Your laptop sends its codes again to a partner who joins late or reconnects. All of that is passed along and never stored on our servers. No audio or transcript goes between laptops. Partners see your name as the game's host, and you see theirs.",
        "An invite email goes to the address you type, once. We don't keep that address.",
      ],
    },
    {
      id: "minors",
      title: "Players and young people",
      body: [
        "Rosters name student athletes, many under 18. We keep only what's on the rosters and stats you upload, show it only to you and the partners you invite, and delete it when you delete the team or your account. The announcer who saves a roster is responsible for having the right to use it.",
        <>A player or parent who wants a name taken out can {write}, with the school and the name, and we will remove it.</>,
        `${APP_NAME} accounts are for people 13 and older. If you're under 18, you need a parent's, guardian's or school's OK to use ${APP_NAME}.`,
      ],
    },
    {
      id: "cookies",
      title: "Cookies and browser storage",
      body: [
        `One sign-in cookie keeps you signed in for ${SESSION_DAYS} days, and a short-lived one is used while you sign in with Google. Your browser keeps the game log, what's gray on your last few boards (as short codes), the post-game counts until they're saved, your mic choice and your display setting. There are no advertising, analytics or tracking cookies.`,
      ],
    },
    {
      id: "keep",
      title: "How long we keep it",
      body: [
        `Your account, teams and games stay until you delete them. A game you set up and never started is deleted ${STALE_DRAFT_DAYS} days after its date. Usage events and your answers to the two questions are deleted after ${years(EVENTS_KEEP_DAYS)}. Deleted data leaves our database backups within 7 days.`,
      ],
    },
    {
      id: "choices",
      title: "Your choices",
      body: [
        "You can delete a player, a team or a game at any time, and turn off each kind of email in your profile.",
        "Delete my account, at the bottom of your profile, deletes your account and everything kept with it at once: teams, players, games, counts, answers and usage events. Partners in your games lose them too. A game log kept in a browser stays there until you clear that browser.",
        <>Wherever you live, you can ask what we keep about you, or ask us to correct or delete it: {write}.</>,
      ],
    },
    {
      id: "changes",
      title: "Changes",
      body: [
        "When this page changes, the date at the top changes. If a change affects what we keep or who sees it, we'll also say so by email to account holders.",
      ],
    },
  ];
}
