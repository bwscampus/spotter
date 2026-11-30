// Draft, pending legal review.
//
// Every statement here describes what the code does today. When the code
// changes what is stored, where, or who reads it, change this page with it.

import type { Metadata } from "next";
import Link from "next/link";
import { PublicPage } from "@/components/PublicPage";
import { CONTACT_EMAIL, CONTACT_MAILTO } from "@/lib/ui/site";
import { APP_NAME } from "@/lib/brand";

export const metadata: Metadata = {
  title: "Privacy",
  description: `What ${APP_NAME} stores, where it is kept, who processes it, and how to delete it.`,
};

export default function Privacy() {
  return (
    <PublicPage title="Privacy policy" updated="November 15, 2026">
      <p>
        This page says what {APP_NAME} keeps, where it is kept, which companies process it for us, and how
        to delete it. We do not sell data and we do not show ads.
      </p>

      <h2>What we store</h2>
      <ul>
        <li>
          Your account: your email address, and if you sign in with Google, the name and account id Google gives us. When
          the account was made and last signed in, and when you agreed to the upload terms.
        </li>
        <li>
          A spending record: for each paid step (reading an import, the speech service), the date, which feature it was
          and what it cost us. Not what was in it.
        </li>
        <li>
          The rosters you save: school, mascot and team color, and for each player their name, jersey number, position,
          grade, height, weight, how the name is said, the ways the speech service has written it, and the short facts
          (up to five) you type or import.
        </li>
        <li>The season stats you import for those players.</li>
        <li>
          The schedules you save for those teams: each game&apos;s date, opponent, home or away, score and whether it is a
          league game.
        </li>
        <li>
          For each game you call: when it started, how long the microphone was on, and counts such as how many cards were
          shown. Not what was said.
        </li>
        <li>The feedback you give at the end of a game: a rating, the boxes you tick, and an optional short note.</li>
        <li>
          Usage analytics: which screens and buttons were used, with codes and counts only. Analytics never hold a player
          name, a jersey number, anything that was said, or anything from a file you uploaded.
        </li>
        <li>
          Crash reports: the error&apos;s name, the first line of its message, the page it happened on, and when. Kept 90
          days.
        </li>
      </ul>
      <p>
        We never keep the files you upload. A roster, stats or schedule file is read in memory to pull out what it says,
        then dropped.
        We never record audio.
      </p>

      <h2>Where it is kept</h2>
      <ul>
        <li>
          Your account, rosters, stats, schedules, game counts, feedback, analytics and crash reports are kept in a database run by
          Railway, in the United States. Each account can read only its own data. If you sign up with an email and a
          password, only a scrambled form of the password (a hash) is kept, never the password itself.
        </li>
        <li>
          The game you have open, and a log of each game (the transcript of what the microphone heard, and which cards went
          up), are kept in your own browser on the laptop you call from. They are not sent to us, except the shared game log
          described below. You can download a game&apos;s log from Past games, and deleting a game there clears its log from
          that browser.
        </li>
      </ul>

      <h2>Who processes it</h2>
      <ul>
        <li>
          <strong>Anthropic&apos;s Claude, through OpenRouter</strong>, reads the roster, season stats, schedule and other
          files you import, and the text you paste, to turn them into a list of players, their stats and storylines, and a
          team&apos;s games. Every request
          is routed only to providers that keep nothing and do not train on it (OpenRouter&apos;s zero data retention
          routing, with data collection denied). Nothing from that is kept by {APP_NAME} except what you save.
        </li>
        <li>
          <strong>Deepgram</strong> turns the microphone audio into text while you call a game. The audio is streamed and not
          recorded by {APP_NAME}, and we ask Deepgram not to use it to improve its models (their mip_opt_out setting). The
          surnames on tonight&apos;s rosters are sent with it as hints, so the names are heard correctly.
        </li>
        <li>
          <strong>Google</strong>, if you choose to sign in with Google, tells us your email address and name. The sign-in
          page loads Google&apos;s sign-in button, so Google can see that the page was opened even if you do not use it.
        </li>
        <li>
          <strong>Resend</strong> sends the emails {APP_NAME} sends you (confirming your address, resetting your password).
          It receives your email address and the email itself.
        </li>
        <li>
          <strong>Railway</strong> hosts the site. Its logs from {APP_NAME} hold error codes, counts and timings, never roster
          content. Like any web host, it also logs the address (IP) each request came from and the page asked for.
        </li>
      </ul>

      <h2>The shared game log</h2>
      <p>
        To find where name spotting goes wrong in real games, {APP_NAME} sends a scrubbed copy of a game&apos;s log when the
        game ends. This is on by default. You can turn it off on the game setup screen, or from the live screen&apos;s menu
        until the game ends.
      </p>
      <ul>
        <li>
          It keeps players&apos; last names as they were said and spelled, how each name is meant to be said, and the
          transcript, so a mistake can be read against the name.
        </li>
        <li>
          It keeps the game as it was set up: each player&apos;s number, position and season stats, the names {APP_NAME}
          listened for and the game&apos;s settings, so the game can be replayed through new versions of {APP_NAME} to check
          they do better.
        </li>
        <li>
          It replaces first names and school names with tags such as [H22] (home team, number 22). A first name that is on
          neither roster can slip through, because the transcript has no capital letters to find it by, and so can one that
          is also, or sounds like, another player&apos;s last name.
        </li>
        <li>It has no audio, no game id, and times only as offsets from the start of the game.</li>
        <li>
          It is stored with a one-way code made from your account id, so it can be deleted with your account. It is kept 90
          days, then deleted, and only we can read it.
        </li>
      </ul>

      <h2>Booth partners</h2>
      <p>
        You can invite up to two other announcers into a game you set up, with a code, a link, or as a saved booth partner
        added by email. While that game is set up or being called, each partner&apos;s own account can read the game&apos;s two
        rosters as you saved them: names, numbers, season stats, how each name is said and the facts you added. They cannot
        change them. That ends when you end the game or take the partner out of it.
      </p>
      <ul>
        <li>
          When a card goes up on one laptop, the others are told which player it was, by the roster&apos;s own id for the
          player, as it happens. That is passed along and never stored. No audio and no transcript go between the laptops.
        </li>
        <li>
          We keep who is in each game&apos;s booth, the game&apos;s code (and the link only as a one-way code), and a saved
          partner&apos;s email address until you remove the partner or delete your account. Each partner&apos;s own game
          keeps his own counts, including how many cards came from your mic.
        </li>
        <li>Your partners see your name from Google, or your email address, as the game&apos;s host, and you see theirs.</li>
      </ul>

      <h2>Players and parents</h2>
      <p>
        Rosters name high school players, many of them under 18. The announcer who saves a roster is responsible for having
        the right to use it. If you are a player or a parent and want a name removed, write to{" "}
        <a href={CONTACT_MAILTO}>{CONTACT_EMAIL}</a> with the school and the name, and we will remove it.
      </p>

      <h2>Cookies and browser storage</h2>
      <p>
        {APP_NAME} uses one sign-in cookie to keep you signed in, and a short-lived one (10 minutes) while you sign in with
        Google; Google&apos;s sign-in button may set its own. It uses your browser&apos;s storage for the open game, the
        game logs and a few settings. There are no advertising or tracking cookies.
      </p>

      <h2>Deleting your data</h2>
      <p>
        Go to <Link href="/settings">Settings</Link> and choose Delete my account. That deletes your account and everything
        stored with it: rosters, stats, schedules, game counts, feedback, analytics, spending records, crash reports and your
        shared game logs. It also
        clears the open game and game logs in the browser you delete it from. Logs kept in another browser stay there until
        you clear that browser. You can also delete a single team or a single game at any time.
      </p>

      <h2>Contact</h2>
      <p>
        Questions about your data: <a href={CONTACT_MAILTO}>{CONTACT_EMAIL}</a>.
      </p>
    </PublicPage>
  );
}
