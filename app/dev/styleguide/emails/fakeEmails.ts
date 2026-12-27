import { dayBeforeEmail, preGameEmail, recapEmail, type EmailGame, type EmailLinks, type RecapEntry } from "@/lib/email/gameEmails";
import { inviteEmail } from "@/lib/email/inviteEmail";
import { SEASON_STARTS, seasonStartEmail, TIPS, tipEmail } from "@/lib/email/offSeason";
import type { RecapPlayer, RecapView } from "@/lib/recap/view";
import { fakeRecap } from "../recap/fakeRecap";

// Every email StatCast sends about games, with made-up games and players
// (docs/TECH_RULES.md rule 10), for Jed to see before any is sent (Dec 6).
// Nothing here sends or saves.

const links: EmailLinks = { appUrl: "https://test.thestatcast.com", unsubscribe: "https://test.thestatcast.com/unsubscribe?t=sample", replies: true };
/** The real one is a Railway setting, never in the code. */
const MAILING_ADDRESS = "[the mailing address set in Railway]";

const ZONE = "America/Los_Angeles";
const varsity: EmailGame = {
  id: "practice",
  home: "Ashford Glen",
  away: "Kettle Creek",
  neutral: false,
  startsAt: new Date("2026-12-12T03:00:00Z"),
  timeZone: ZONE,
};
const early: EmailGame = {
  id: "early",
  home: "Linden Grove",
  away: "Harbor Point",
  neutral: false,
  startsAt: new Date("2026-12-12T01:00:00Z"),
  timeZone: ZONE,
};

const player = (team: string, jersey: string, first: string, last: string): RecapPlayer => ({
  id: `${team}-${jersey}`,
  teamId: team,
  team,
  jersey,
  first,
  last,
  pronunciation: null,
});
const earlyRecap: RecapView = {
  gameId: "early",
  startsAt: early.startsAt.toISOString(),
  gameDate: "2026-12-11",
  teams: [
    { name: "Harbor Point Mariners", score: null },
    { name: "Linden Grove Lions", score: null },
  ],
  joiner: "at",
  saved: true,
  tiles: 64,
  said: [
    { player: player("Lions", "12", "Marcus", "Abernathy"), count: 18 },
    { player: player("Mariners", "5", "Theo", "Lindqvist"), count: 11 },
    { player: player("Lions", "21", "Jalen", "Okonkwo"), count: 9 },
  ],
  missed: [],
  dropped: [],
};

const tonight: RecapEntry = { game: varsity, view: fakeRecap("full") };
const before: RecapEntry = { game: early, view: earlyRecap };

export interface SampleEmail {
  key: string;
  title: string;
  when: string;
  email: { subject: string; text: string; html: string };
}

export const SAMPLE_EMAILS: readonly SampleEmail[] = [
  { key: "day-before", title: "The day before, one game", when: "9 AM the day before, in the game's time zone", email: dayBeforeEmail([varsity], links) },
  { key: "day-before-two", title: "The day before, two games that day", when: "9 AM the day before", email: dayBeforeEmail([varsity, early], links) },
  { key: "pre-game", title: "About 90 minutes before", when: "90 minutes before the first game of the day", email: preGameEmail([varsity], links) },
  {
    key: "pre-game-two",
    title: "About 90 minutes before, two games that day",
    when: "90 minutes before the first one",
    email: preGameEmail([varsity, early], links),
  },
  { key: "recap", title: "The recap", when: "8 AM the next morning, for games you ended", email: recapEmail([tonight], links) },
  { key: "recap-two", title: "The recap, two games that day", when: "8 AM the next morning", email: recapEmail([tonight, before], links) },
  ...TIPS.map((tip, index) => ({
    key: `tip-${index + 1}`,
    title: `Tip ${index + 1} of ${TIPS.length}`,
    when: "Between seasons, one a month at most, in this order",
    email: tipEmail(index, links, MAILING_ADDRESS),
  })),
  {
    key: "season-start",
    title: "Season starts in two weeks (basketball)",
    when: "Two weeks before the sport's usual start, to accounts that call it",
    email: seasonStartEmail(
      SEASON_STARTS.find((s) => s.sport === "basketball")!,
      links,
      MAILING_ADDRESS,
    ),
  },
  {
    key: "invite",
    title: "A booth-partner invite",
    when: "When the announcer types an address on the Invite page and presses Send (the item 3 mockup)",
    email: inviteEmail({ host: "Dana Reyes", game: varsity }, "https://test.thestatcast.com/join/sample", true),
  },
  {
    key: "invite-no-name",
    title: "A booth-partner invite, from an account with no name",
    when: "The same, when the announcer hasn't given a name",
    email: inviteEmail({ host: null, game: varsity }, "https://test.thestatcast.com/join/sample", true),
  },
];
