// A made-up game in the shape of SIDEARM's game.json?detail=full, as a real finished one had it on Dec 29 (lib/live/stats/sidearm.ts).
// Every school and player is invented: never put a real feed in the repo.

export type Row = [number: string, first: string, last: string, line: Record<string, string> | null];

const people = (rows: Row[]) =>
  rows.map(([UniformNumber, FirstName, LastName], i) => ({ Team: "HomeTeam", FirstName, LastName, UniformNumber, Photo: "", PersonId: `90${i}` }));
const values = (rows: Row[]) =>
  rows.flatMap(([Uni, first, last, line], i) => (line ? [{ Uni, Name: `${first[0]}. ${last.toUpperCase()}`, Position: "G", CurrentlyInGame: "", ...line, PersonId: `90${i}` }] : []));
const team = (rows: Row[]) => ({
  TopPerformer: { FirstName: rows[0]?.[1], LastName: rows[0]?.[2], UniformNumber: rows[0]?.[0] },
  Players: people(rows),
  PlayerGroups: { Players: { Title: "Players", Key: { Uni: "Uni", Points: "Pts" }, Descriptions: { Points: "Points" }, Values: values(rows) } },
  Totals: { Values: { Points: "99", Fgam: "40-80" } },
  PeriodStats: [],
});

/** 5-9 shooting, 2-4 from three, and the rest at the line. */
export const line = (points: number, more: Record<string, string> = {}): Record<string, string> => ({
  Minutes: "24",
  Fgam: "5-9",
  ShootingPercentage: "55.6%",
  Tpam: "2-4",
  Tppercentage: "50.0%",
  Ftma: `${points - 12}-6`,
  Ftp: "33.3%",
  TotalRebounds: "6",
  OffensiveRebounds: "2",
  DefensiveRebounds: "4",
  Assists: "3",
  Turnovers: "1",
  Blocks: "0",
  Steals: "2",
  PersonalFouls: "2",
  TechnicalFouls: "0",
  Efficiency: "16.0",
  PointsPerMinute: ".462",
  Points: String(points),
  ...more,
});

export function sidearmGame({
  home = {
    name: "Ashford Glen",
    score: 41,
    rows: [
      ["00", "Obinna", "Nwachukwu", null],
      ["05", "Kacper", "Przybylski", line(14)],
    ] as Row[],
  },
  away = { name: "Kettle Creek", score: 38, rows: [["3", "Tyson", "Hargrove", line(13)]] as Row[] },
  game = {} as Record<string, unknown>,
} = {}) {
  return {
    Game: {
      Type: "BasketballGame",
      HasStarted: true,
      IsComplete: false,
      Date: "12/11/2026",
      DateUTC: null,
      StartTime: "7:00 PM",
      ClientAbbrev: "ashfordglen",
      ClientHostname: "ashfordglen.com",
      GlobalSportShortname: "mbball",
      PeriodsRegulation: 2,
      Period: 2,
      ClockSeconds: 754,
      Rules: { PeriodMinutes: 20, PeriodName: "Half", OTMinutes: 5 },
      HomeTeam: { Id: "AG", Name: home.name, Score: home.score, PeriodScores: [] },
      VisitingTeam: { Id: "KC", Name: away.name, Score: away.score, PeriodScores: [] },
      ...game,
    },
    // Not tonight's: never read.
    Leaders: { HomeTeam: { Points: [{ Name: "K. PRZYBYLSKI", Value: "77" }] } },
    SeasonStats: { HomeTeam: team([["05", "Kacper", "Przybylski", line(12, { Points: "250" })]]) },
    Stats: { HomeTeam: team(home.rows), VisitingTeam: team(away.rows) },
    Plays: [],
  };
}
