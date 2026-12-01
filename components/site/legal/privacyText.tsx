import Link from "next/link";
import { APP_NAME } from "@/lib/brand";
import { RETAIN_DAYS } from "@/lib/log/scrub";
import { CONTACT_EMAIL, CONTACT_MAILTO } from "@/lib/ui/site";
import type { LegalSection, ShortLine } from "./LegalPage";

// =============================================================================
// The privacy policy's words.
//
// EVERY STATEMENT HERE DESCRIBES WHAT THE CODE DOES TODAY. When the code
// changes what is stored, where, or who processes it, change this file in the
// same pull request. Facts nobody has given yet stay as [PLACEHOLDER].
// =============================================================================

const LINK = "text-sb-ink underline hover:text-sb-stamp";
const email = (
  <a href={CONTACT_MAILTO} className={LINK}>
    {CONTACT_EMAIL}
  </a>
);

export const PRIVACY_SHORT: readonly ShortLine[] = [
  ["YOUR VOICE", "Never stored. Streamed for recognition only while the board is listening."],
  ["YOUR FILES", "Read, then deleted. We keep the roster rows you approve."],
  ["GAME LOGS", "Off by default. If you turn it on, first names and school names are taken out first. Last names stay."],
  ["SELLING DATA", "We don't."],
];

export const PRIVACY_SECTIONS: readonly LegalSection[] = [
  {
    title: "Who we are",
    body: [
      `${APP_NAME} is run by [PLACEHOLDER: legal name], [PLACEHOLDER: address]. "We" means us. "You" means the person using the website.`,
    ],
  },
  {
    title: "What we collect",
    body: ["Only what the product needs to work."],
    list: [
      "Account: your email address, and either a password (stored only as a scrambled hash, never the password itself) or the name and account id Google gives us when you sign in with Google. When the account was made and last signed in, and when you agreed to the upload terms. Which page of this website you signed up from, and a campaign code if the link you followed carried one.",
      "Wrong password tries: a count kept against a scrambled form (a hash) of the address that was typed, never the address itself. Five in a row pause password sign-in for that address for 15 minutes. The count is deleted when the address signs in, and within a few days if it doesn't.",
      "Team data you approve: school, mascot and team color, and for each player their name, number, position, grade, height, weight, how the name is said, the ways the speech service has written it, short facts you add, season stats, and the team's schedule.",
      "What you tell us in setup: what to call you, the sports you call (and the ones you would like us to add), the kinds of announcing you do, and your default board.",
      "For each game you call: when it started, how long the microphone was on, and counts such as how many boxes opened. Not what was said.",
      "The feedback you give after a game: a rating, the boxes you tick, and an optional short note.",
      "Usage analytics: which screens and buttons were used, as codes and counts only. Never a player's name, a jersey number, anything that was said, or anything from a file you uploaded.",
      "Crash reports: the error's name, the first line of its message, the page it happened on, and when. Kept 90 days.",
      "A spending record: for each paid step (reading an upload, the speech service), the date, which feature it was and what it cost us. Not what was in it.",
      "A message you send through the contact form is emailed to us. It is not kept in the product.",
    ],
  },
  {
    title: "Your voice",
    body: [
      `When the live board is listening, audio is streamed to Deepgram to turn speech into text. ${APP_NAME} never records or stores audio, and we ask Deepgram not to use it to improve its models. The surnames on that game's rosters are sent with it as hints, so the names are heard correctly.`,
      "The text is matched to the names on your board in your own browser. A log of each game (what the microphone heard as text, and which boxes opened) is kept in that browser, on the laptop you call from. It is not sent to us unless you turn on the shared game log below.",
      "On the website demo, speech recognition runs through your browser's own speech service, under that browser's policy. We receive nothing from it.",
    ],
  },
  {
    title: "Files you upload",
    body: [
      "Rosters, stat sheets, schedules, photos and pasted text are read to pull out team data, then dropped. We never store the files themselves, on disk or anywhere else. We keep only the rows you approve on the review screen.",
      "The reading is done by Anthropic's Claude, through OpenRouter. Every request is sent only to providers that keep nothing and do not train on it.",
    ],
  },
  {
    title: "Game logs (opt-in)",
    body: [
      "Sharing a game's log with us is off unless you turn it on for that game. If you do, a scrubbed copy is sent when the game ends, so we can find names the board missed.",
    ],
    list: [
      "It keeps players' last names as they were said and spelled, how each name is meant to be said, and the text of what was heard, so a mistake can be read against the name.",
      "It keeps the game as it was set up: each player's number, position and season stats, and the game's settings.",
      "It replaces first names and school names with tags such as [H22] (home team, number 22). A first name that is on neither roster can slip through.",
      "It has no audio and no game id, and its times are only offsets from the start of the game.",
      `It is stored with a one-way code made from your account id, so it is deleted with your account. It is kept ${RETAIN_DAYS} days, then deleted, and only we can read it.`,
    ],
  },
  {
    title: "How we use it",
    body: ["To run the product, keep your account secure, fix problems and answer you. We don't sell your data and we don't use it for ads."],
  },
  {
    title: "Who we share with",
    body: ["Companies that run parts of the service for us. We share data with authorities only when the law requires it."],
    list: [
      "Railway hosts the site and its database, in the United States. Like any web host, it logs the address (IP) each request came from and the page asked for.",
      "Deepgram turns microphone audio into text while the board is listening.",
      "OpenRouter, and through it Anthropic's Claude, reads the files and text you upload.",
      "Resend sends our emails (confirming your address, resetting a password, a booth partner invite) and delivers contact form messages to us.",
      "Google, if you choose to sign in with Google. The sign-in page loads Google's button, so Google can see that the page was opened even if you don't use it.",
    ],
  },
  {
    title: "Booth partners",
    body: [
      "You can invite up to two other announcers into a game you set up. While that game is set up or being called, each partner's own account can read the game's two rosters as you saved them. They cannot change them. That ends when you end the game or take the partner out of it.",
      "When a box opens on one laptop, the others are told which player it was, as it happens. That is passed along and never stored. No audio and no transcript go between the laptops. Partners see your name or email address as the game's host, and you see theirs.",
    ],
  },
  {
    title: "Minors",
    body: [
      "Rosters name high school athletes, many of them under 18. We keep only what's on the rosters and stat sheets you upload, show it only to you and the booth partners you invite, and delete it when you delete the team. The announcer who saves a roster is responsible for having the right to use it.",
      <>
        A player or parent who wants a name removed can write to {email} with the school and the name, and we will remove it.
      </>,
      `${APP_NAME} accounts are for people 13 and older. [PLACEHOLDER: terms for users under 18, COPPA/CCPA review]`,
    ],
  },
  {
    title: "Cookies and browser storage",
    body: [
      `${APP_NAME} uses one sign-in cookie to keep you signed in, and a short-lived one (10 minutes) while you sign in with Google; Google's button may set its own. It uses your browser's storage for the open game, the game logs and a few settings. There are no advertising or tracking cookies.`,
    ],
  },
  {
    title: "How long we keep it",
    body: [
      `Account data stays until you delete your account. Teams stay until you delete them. Shared game logs and crash reports are deleted after 90 days. A game you set up and never started is deleted once it is more than 14 days past its date. Deleted data is gone from backups within [PLACEHOLDER] days.`,
    ],
  },
  {
    title: "Your choices and rights",
    body: [
      <>
        You can delete a team, a game, or your whole account from{" "}
        <Link href="/settings" className={LINK}>
          Settings
        </Link>
        . Deleting your account deletes everything stored with it, including your shared game logs. You can download a game&apos;s log from your games list.
        Logs kept in another browser stay there until you clear that browser.
      </>,
      "California residents have extra rights under the CCPA. [PLACEHOLDER: rights request process]",
    ],
  },
  {
    title: "Changes and contact",
    body: [
      "[PLACEHOLDER: how changes to this policy are announced.] The date at the top says when it last changed.",
      <>Questions about your data: {email}.</>,
    ],
  },
];
