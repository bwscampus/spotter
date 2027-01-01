import { hasRoster, withRoster } from "./rosterFromStats";
import { plain, statRowIsPlayer } from "./samePlayer";
import { couldBeSameTeam, sameSchool } from "./sameTeam";
import type { ReadFile } from "./upload/problems";
import type { Player, TeamInfo } from "./upload/types";

// =============================================================================
// Which teams an upload is about, and which files are whose (Jed, Dec 30:
// "both teams in one file", "several files at once"). An announcer calls a
// game between two teams, so two rosters in one drop are two teams, never one
// team and a file that's thrown away. And a roster photographed in two halves
// is one roster. Pure, and used on both sides: the browser asks which team
// first, the server saves the one it's given.
// =============================================================================

export type ReadTeam = {
  team: TeamInfo;
  /** Everything about it, as it was read: what the browser sends to be saved. */
  files: ReadFile[];
  /** The same with one roster among them: its pages put together, or made from the stats. */
  joined: ReadFile[];
  players: Player[];
  /** "stats": there was no roster, and the stats named everyone. */
  from: "roster" | "stats";
};

const hasStats = ({ answer }: ReadFile) => answer.stats.length > 0;

/** A file that lists several teams, as a file for each. Every file gets its own place again. */
export function splitTeams(files: readonly ReadFile[]): ReadFile[] {
  return files
    .flatMap(({ answer }) => {
      const { otherTeams, players, stats } = answer;
      if (otherTeams.length === 0) return [answer];
      return [null, ...otherTeams].flatMap((other, which) => {
        const mine = <T extends { team?: number }>(items: readonly T[]) =>
          items.filter((item) => (item.team ?? 0) === which).map((item): T => ({ ...item, team: undefined }));
        const [people, tables] = [mine(players), mine(stats)];
        if (other && people.length === 0 && tables.length === 0) return [];
        return [
          {
            ...answer,
            kinds: answer.kinds.filter((kind) => (kind === "roster" ? people.length > 0 : kind === "stats" ? tables.length > 0 : !other)),
            // The coach, the storylines, the team's boxes and the schedule are the file's own team's.
            ...(other ? { team: { ...answer.team, coach: null, storylines: [], ...other }, schedule: [], cards: [] } : {}),
            otherTeams: [],
            players: people,
            stats: tables,
          },
        ];
      });
    })
    .map((answer, index) => ({ index, answer }));
}

/** The same whole name, or one number, one surname and first names that don't disagree ("J. Harrow" is "Jonas Harrow", but brothers are two). */
function samePerson(a: Player, b: Player): boolean {
  if (plain(`${a.first} ${a.last}`) === plain(`${b.first} ${b.last}`)) return true;
  if (a.number === null || a.number !== b.number || !statRowIsPlayer(a, b)) return false;
  const [x, y] = [plain(a.first), plain(b.first)];
  return x === "" || y === "" || ((x.length === 1 || y.length === 1) && x[0] === y[0]);
}

/** How many of a page's numbers another player already wears, before the page is taken for another team's. */
const MAX_CLASHES = 0.2;

/** Two pages of one roster: nothing says they differ, and they don't put different people in the same numbers. */
function onePage(first: ReadFile, next: ReadFile): boolean {
  const [a, b] = [first.answer, next.answer];
  if (!couldBeSameTeam(a.team, b.team)) return false;
  if (a.team.level !== null && b.team.level !== null && a.team.level !== b.team.level) return false;
  if (a.team.season !== null && b.team.season !== null && a.team.season !== b.team.season) return false;
  const clashes = b.players.filter(
    (player) => player.number !== null && !a.players.some((had) => samePerson(had, player)) && a.players.some((had) => had.number === player.number),
  );
  return clashes.length <= b.players.length * MAX_CLASHES;
}

/** One team's files with the pages of its roster put together: everyone once, in order, and what one page leaves blank from the other. */
export function joinRosters(files: readonly ReadFile[]): ReadFile[] {
  const out = [...files];
  const first = out.findIndex(hasRoster);
  for (let i = first + 1; first >= 0 && i < out.length; i++) {
    if (!hasRoster(out[i]) || !onePage(out[first], out[i])) continue;
    const players = out[first].answer.players.map((player) => ({ ...player }));
    for (const player of out[i].answer.players) {
      const had = players.find((one) => samePerson(one, player));
      if (!had) players.push(player);
      else for (const [key, value] of Object.entries(player)) if (had[key as keyof Player] === null) Object.assign(had, { [key]: value });
    }
    const { team } = out[first].answer;
    const more = out[i].answer.team;
    out[first] = {
      ...out[first],
      // The page with the heading on it isn't always the first.
      answer: {
        ...out[first].answer,
        players,
        team: { ...more, ...Object.fromEntries(Object.entries(team).filter(([, value]) => value !== null)), storylines: team.storylines } as TeamInfo,
      },
    };
    out[i] = { ...out[i], answer: { ...out[i].answer, players: [], kinds: out[i].answer.kinds.filter((kind) => kind !== "roster") } };
  }
  return out;
}

/** The teams in an upload, in its order, and the files that are about none of them. */
export function sortTeams(read: readonly ReadFile[]): { teams: ReadTeam[]; left: ReadFile[] } {
  const files = splitTeams(read);
  const groups: ReadFile[][] = [];
  const roster = (group: readonly ReadFile[]) => joinRosters(group).find(hasRoster);

  for (const file of files.filter(hasRoster)) {
    const mine = groups.find((group) => onePage(roster(group)!, file));
    if (mine) mine.push(file);
    else groups.push([file]);
  }

  /** The team a file with no roster in it goes with: the one it names, or the one whose players it names. */
  const home = (file: ReadFile, among: ReadFile[][]) => {
    const could = among.filter((group) => group.every((one) => couldBeSameTeam(one.answer.team, file.answer.team)));
    if (could.length < 2) return could[0];
    const named = (group: ReadFile[]) => {
      const players = roster(group)?.answer.players ?? [];
      return file.answer.stats.flatMap((table) => table.rows).filter((row) => players.some((player) => statRowIsPlayer(row, player))).length;
    };
    return could.reduce((best, group) => (named(group) > named(best) ? group : best));
  };

  const left: ReadFile[] = [];
  // Stats with no roster of their own can be a team's too, if they name enough people.
  const loose: ReadFile[][] = [];
  for (const file of files.filter((one) => !hasRoster(one) && hasStats(one))) {
    const mine = home(file, groups) ?? home(file, loose);
    if (mine) mine.push(file);
    else loose.push([file]);
  }
  const teams = [...groups, ...loose].flatMap((group) => {
    const from = withRoster(group).files.find(hasRoster);
    if (!from) left.push(...group);
    return from ? [{ team: from.answer.team, files: group }] : [];
  });
  for (const file of files.filter((one) => !hasRoster(one) && !hasStats(one))) {
    const mine = teams.find((one) => couldBeSameTeam(one.team, file.answer.team));
    if (mine) mine.files.push(file);
    else left.push(file);
  }

  for (const { files: mine } of teams) mine.sort((a, b) => a.index - b.index);
  return {
    teams: teams
      .sort((a, b) => a.files[0].index - b.files[0].index)
      .map(({ files: mine }): ReadTeam => {
        const { files: withPlayers, made } = withRoster(mine);
        const joined = joinRosters(withPlayers);
        const { team, players } = joined.find(hasRoster)!.answer;
        return { team, files: mine, joined, players, from: made ? "stats" : "roster" };
      }),
    left,
  };
}

export const teamsIn = (read: readonly ReadFile[]): ReadTeam[] => sortTeams(read).teams;

const LEVEL_NAME = { varsity: "varsity", jv: "JV", freshman: "freshman", other: null } as const;

/** A line for each file in an upload that this team can't use: whose it is, or what it is when it doesn't say. */
export function notUsedNotes(mine: TeamInfo | null, others: readonly ReadFile[]): string[] {
  const notes = others.map((file) => {
    const { team } = file.answer;
    const label = teamLabel(team);
    if (!label || (mine && couldBeSameTeam(mine, team))) {
      const otherSport = team.sportCode !== null && (mine === null || (mine.sportCode !== null && mine.sportCode !== team.sportCode));
      if (!label && otherSport) return `Nothing about ${(team.sport ?? team.sportCode!).toLowerCase()} was used here: that's another team.`;
      if (!hasRoster(file)) {
        const what = hasStats(file) ? "a stats sheet" : file.answer.schedule.length > 0 ? "a schedule" : (file.answer.looksLike ?? "another page");
        return `There was ${what} too. It wasn't used${label ? "" : ": it doesn't say which team it's for"}.`;
      }
      const which = (team.level && team.level !== mine?.level && LEVEL_NAME[team.level]) || (team.season !== mine?.season && team.season) || null;
      return which ? `The ${which} roster wasn't used here.` : "There was a second roster too. Only the first one was used.";
    }
    return `Nothing about ${label} was used here: that's another team.`;
  });
  return [...new Set(notes)];
}

/** "Quillfeather Prep Herons", or null for a team its file never names. */
export const teamLabel = (team: Pick<TeamInfo, "school" | "mascot">): string | null => [team.school, team.mascot].filter(Boolean).join(" ") || null;

/** Is this file about another team: another school, or another sport. */
export function aboutAnotherTeam(file: ReadFile, team: { school: string; sport: string }): boolean {
  const { school, sportCode } = file.answer.team;
  return (school !== null && !sameSchool(school, team.school)) || (sportCode !== null && sportCode !== team.sport);
}

/** The players a team with none would start from, and whether they're a roster's or a stats sheet's: its own half of a box score, never the other school's. */
export function startsFrom(
  team: { school: string; sport: string },
  read: readonly ReadFile[],
): { from: "roster" | "stats"; players: readonly Player[] } | null {
  const mine = joinRosters(splitTeams(read).filter((file) => !aboutAnotherTeam(file, team)));
  const { files, made } = withRoster(mine);
  const roster = files.find(hasRoster);
  return roster ? { from: made ? "stats" : "roster", players: roster.answer.players } : null;
}
