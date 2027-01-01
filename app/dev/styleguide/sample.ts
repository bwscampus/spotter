// Made-up data for the styleguide and its sample screen. Every name is invented:
// no real player, school or person (docs/TECH_RULES.md rule 10).

export const sampleUser = { firstName: "Dana", initials: "DR" };

export const sampleGame = {
  when: "Friday, December 5, 7:00 PM",
  home: "Harbor Point Mariners",
  away: "Linden Grove Lions",
  sport: "Basketball",
  partner: "No partner yet",
};

export const samplePeriods = ["1w", "1m", "6m", "1y", "YTD", "All"] as const;
export type SamplePeriod = (typeof samplePeriods)[number];

export const sampleMetrics = [
  { label: "Games created", value: 6, points: [0, 1, 1, 2, 3, 3, 4, 6] },
  { label: "Games called", value: 4, points: [0, 0, 1, 1, 2, 2, 3, 4] },
  { label: "Tiles shown", value: 312, points: [0, 18, 40, 95, 130, 190, 240, 312] },
  { label: "Teams created", value: 3, points: [0, 1, 1, 1, 2, 2, 3, 3] },
];

export const sampleTabs = [
  { label: "Home", href: "/dev/styleguide/home" },
  { label: "Teams", href: "/dev/styleguide/teams" },
  { label: "Games", href: "/dev/styleguide/games" },
  { label: "Boards", href: "/dev/styleguide/my-board" },
];
