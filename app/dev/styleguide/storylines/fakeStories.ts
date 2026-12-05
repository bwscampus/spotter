import type { Storyline } from "@/lib/storylines/types";

// Made-up storylines for the practice teams (Kettle Creek Comets at Ashford
// Glen Falcons), as the build will work them out, matching the mockups' made-up
// schedules and stats: every name, number and date is invented. Player ids
// match the voice mockups' fake game ("<team>-<jersey>"). In the list's own
// order, so the first five are the ones pinned until the announcer chooses.

const row = (r: Storyline): Storyline => r;

export const FAKE_STORIES: Storyline[] = [
  row({
    key: "milestone:falcons-0:pts:1000",
    kind: "milestone",
    side: "home",
    playerId: "falcons-0",
    who: "falcons-0",
    about: "Jaylen Pruitt, Falcons",
    headline: "Pruitt is 12 points from 1,000",
    support: "988 career points, averaging 19.0 this season",
    source: "Falcons career stats, uploaded Dec 2",
  }),
  row({
    key: "uploaded:home:0",
    kind: "uploaded",
    side: "home",
    playerId: "falcons-0",
    who: "falcons-0",
    about: "Jaylen Pruitt, Falcons",
    headline: "Pruitt has 15 or more in every game",
    support: "",
    source: "a Falcons upload, Nov 28",
  }),
  row({
    key: "leader:comets-3:pts",
    kind: "leader",
    side: "away",
    playerId: "comets-3",
    who: "comets-3",
    about: "Tyson Hargrove, Comets",
    headline: "Hargrove leads the Comets at 22.0 points",
    support: "Next best: Tuipulotu, 12.5",
    source: "Comets stats, uploaded Dec 1",
  }),
  row({
    key: "meeting:2027-01-22",
    kind: "meeting",
    side: "both",
    playerId: null,
    who: null,
    about: "Both teams",
    headline: "First of two meetings this season",
    support: "Again Jan 22 at Kettle Creek",
    sides: {
      home: { headline: "First of two with the Comets", support: "Again Jan 22 at Kettle Creek" },
      away: { headline: "First of two with the Falcons", support: "Again Jan 22 at Kettle Creek" },
    },
    source: "Falcons and Comets schedules",
  }),
  row({
    key: "high:away",
    kind: "high",
    side: "away",
    playerId: null,
    who: null,
    about: "Comets",
    headline: "Comets' best night: 82 at Seaview",
    support: "Dec 1; they average 77.3",
    source: "Comets schedule, uploaded Nov 30",
  }),
  row({
    key: "streak:home:at-home",
    kind: "streak",
    side: "home",
    playerId: null,
    who: null,
    about: "Falcons",
    headline: "Falcons have won 9 straight at home",
    support: "Last home loss Feb 12, to Briar Point",
    source: "Falcons schedule, uploaded Nov 28",
  }),
  row({
    key: "uploaded:home:1",
    kind: "uploaded",
    side: "home",
    playerId: "falcons-33",
    who: "falcons-33",
    about: "Xavier Blankenship, Falcons",
    headline: "Blankenship has blocked a shot in every game",
    support: "this season, and twice had five",
    source: "a Falcons upload, Nov 28",
  }),
  row({
    key: "form:home",
    kind: "form",
    side: "home",
    playerId: null,
    who: null,
    about: "Falcons",
    headline: "Falcons won the last one by 28",
    support: "83-55 over Stonegate after a 66-64 loss",
    source: "Falcons schedule, uploaded Nov 28",
  }),
  row({
    key: "leader:comets-1:ast",
    kind: "leader",
    side: "away",
    playerId: "comets-1",
    who: "comets-1",
    about: "Bao Nguyen, Comets",
    headline: "Nguyen leads the Comets in assists",
    support: "5.5 a game, and 2.5 steals",
    source: "Comets stats, uploaded Dec 1",
  }),
  row({
    key: "high:comets-13:pts",
    kind: "high",
    side: "away",
    playerId: "comets-13",
    who: "comets-13",
    about: "Siosaia Tuipulotu, Comets",
    headline: "Tuipulotu's season high: 24 at Seaview",
    support: "Dec 1, with 14 rebounds",
    source: "Comets game stats, uploaded Dec 1",
  }),
];

/** An announcer's own storyline, for the "added" view. */
export const FAKE_NOTE: Storyline = {
  key: "yours:1",
  kind: "yours",
  side: "away",
  playerId: "comets-23",
    who: "comets-23",
  about: "Darius Carter, Comets",
  headline: "Carter's father coached here for 20 years",
  support: "Won the 1998 state title with the Falcons",
  source: "Your note",
};
