import { fromStatsNotes, withRoster } from "./rosterFromStats";
import { currentSeason } from "./firstBoard";
import {
  addStatLine,
  mergeGameLines,
  missedNotes,
  NO_EXTRAS,
  noLines,
  playerExtras,
  playerFor,
  scheduleFrom,
  teamNotes,
  type GameLine,
  type PlayerLines,
  type ScheduleRow,
} from "./firstTeam";
import { cleanCards, cleanExtra, type PlayerExtra, type TeamCard } from "./yourBoard/contents";
import { highSchoolFact } from "./upload/normalize";
import { plain, sameSchool, type ReadFile } from "./upload/problems";
import type { Player, StatRow } from "./upload/types";

// =============================================================================
// A file dropped on a team's own page (SPEC, "Individual Team Section": one
// upload box, and the engine decides what each file is). Pure, so it's tested
// without a database; lib/server/teamUpdate.ts saves what it plans.
//
// - A roster is a new roster ("replace") or players to add ("add"), as the
//   person chose (Jed, Dec 1). Either way a player already on the team keeps
//   what was added by hand: pronunciation, storylines, heard-as forms, the
//   starter mark, and stats unless the files bring new ones.
// - Stats go on the players they belong to, replacing those players' lines.
// - A schedule replaces the team's schedule. The games in a stats sheet are only the
//   ones played, so they add their scores to it (Jed, Dec 29).
// - The team's storylines and coach (Jed, Dec 3) replace the team's own only
//   when a file has some, so a later roster-only file never wipes them. The
//   same goes for the team's own boxes, and for each player's hometown, bats,
//   throws and notes from a finished board (Jed, Dec 28).
// - A file about another team isn't used.
// =============================================================================

/** A player as the database has them, every column save_roster rewrites (db/migrations/0038). */
export interface SavedPlayer {
  jersey: string | null;
  first_name: string | null;
  last_name: string;
  position: string | null;
  grade: string | null;
  height: string | null;
  weight: string | null;
  pronunciations: string[];
  spoken_forms: string[];
  spot_mode: string;
  season_stats: unknown;
  season_lines: string[];
  stats_as_of: string | null;
  heard_as: string[];
  facts: string[];
  starter: boolean;
  /** Career totals and game-by-game lines (0051). */
  career_lines: string[];
  game_lines: GameLine[];
  /** What the person's own board said about them (0062). */
  hometown: string | null;
  bats: string | null;
  throws: string | null;
  extra: PlayerExtra | null;
}

export type UpdateMode = "replace" | "add";

export interface TeamUpdatePlan {
  /** Every player the team should have, in order, for save_roster; null when the players don't change. */
  players: SavedPlayer[] | null;
  /** The new schedule, or null to leave it. */
  schedule: ScheduleRow[] | null;
  rosterChanged: boolean;
  statsChanged: boolean;
  /** The team's color from the file, for a team that has none yet. */
  color: string | null;
  /** The team's storylines from the files, or null to leave the team's own. */
  storylines: string[] | null;
  /** The coach from the files, or null to leave the team's own. */
  coach: string | null;
  /** The team's boxes from the files, or null to leave the team's own. */
  cards: TeamCard[] | null;
  notes: string[];
}

export type TeamUpdateResult = { ok: true; plan: TeamUpdatePlan } | { ok: false; code: "nothing_usable" | "other_team" | "no_roster" };

const MAX_NOTES_PER_KIND = 4;

/** Is this file about another team: another school, or another sport. */
function aboutAnotherTeam(file: ReadFile, team: { school: string; sport: string }): boolean {
  const { school, sportCode } = file.answer.team;
  return (school !== null && !sameSchool(school, team.school)) || (sportCode !== null && sportCode !== team.sport);
}

/** The player as the upload engine's matching sees them. */
const asPlayer = (player: SavedPlayer): Player => ({
  number: player.jersey,
  first: player.first_name ?? "",
  last: player.last_name,
  position: player.position,
  grade: player.grade,
  height: player.height,
  weight: player.weight,
  pronunciation: player.pronunciations[0] ?? null,
  highSchool: null,
  unsure: false,
});

/** The same person: the same number and last name, or the same whole name. */
/**
 * The same person: the same whole name, or the same number and last name when
 * the first names don't say otherwise (one is missing, or they start alike).
 * Brothers who share a number (Owen and Wesley Harrow, both #7) stay two people.
 */
function samePerson(saved: SavedPlayer, read: Player): boolean {
  if (plain(`${saved.first_name ?? ""} ${saved.last_name}`) === plain(`${read.first} ${read.last}`)) return true;
  const last = plain(read.last || read.first);
  if (saved.jersey === null || read.number === null || saved.jersey !== read.number || plain(saved.last_name) !== last) return false;
  const [a, b] = [plain(saved.first_name ?? ""), plain(read.last ? read.first : "")];
  return a === "" || b === "" || a[0] === b[0];
}

/** The saved player this read one is: a whole-name match first, so a brother never takes the other's place. */
function matchFor(saved: readonly SavedPlayer[], read: Player, used: ReadonlySet<number> = new Set()): number {
  const free = (k: number) => !used.has(k);
  const whole = saved.findIndex((old, k) => free(k) && plain(`${old.first_name ?? ""} ${old.last_name}`) === plain(`${read.first} ${read.last}`));
  return whole >= 0 ? whole : saved.findIndex((old, k) => free(k) && samePerson(old, read));
}

function fresh(read: Player): SavedPlayer {
  return {
    jersey: read.number,
    // A one-name player ("Neymar") is saved as a last name only.
    first_name: read.last ? read.first || null : null,
    last_name: read.last || read.first,
    position: read.position,
    grade: read.grade,
    height: read.height,
    weight: read.weight,
    pronunciations: read.pronunciation ? [read.pronunciation] : [],
    spoken_forms: [],
    spot_mode: "normal",
    season_stats: null,
    season_lines: [],
    stats_as_of: null,
    heard_as: [],
    facts: [highSchoolFact(read.highSchool)].filter((f): f is string => f !== null),
    starter: false,
    career_lines: [],
    game_lines: [],
    ...NO_EXTRAS,
  };
}

/** What the file says about a player, over what was saved; what the file leaves blank stays as it was. */
function updated(saved: SavedPlayer, read: Player): SavedPlayer {
  const name = fresh(read);
  return {
    ...saved,
    jersey: read.number ?? saved.jersey,
    first_name: name.first_name ?? saved.first_name,
    last_name: name.last_name || saved.last_name,
    position: read.position ?? saved.position,
    grade: read.grade ?? saved.grade,
    height: read.height ?? saved.height,
    weight: read.weight ?? saved.weight,
    pronunciations: saved.pronunciations.length > 0 ? saved.pronunciations : name.pronunciations,
    // A high school the file gives joins the facts once, never over one the announcer wrote.
    facts:
      saved.facts.length < 5 &&
      name.facts.length > 0 &&
      !saved.facts.some((f) => /\b(hs|high school)\b/i.test(f) || name.facts.some((n) => n.toLowerCase() === f.toLowerCase()))
        ? [...saved.facts, ...name.facts]
        : saved.facts,
  };
}

/** What a new file says about a player over what an earlier one did: a stats sheet's career line never wipes a board's notes. */
const keepParts = (saved: PlayerExtra | null, read: PlayerExtra | null): PlayerExtra | null =>
  saved && read
    ? cleanExtra({
        tag: read.tag ?? saved.tag,
        notes: read.notes.length ? read.notes : saved.notes,
        lines: read.lines.length ? read.lines : saved.lines,
        from: read.from ?? saved.from,
      })
    : (read ?? saved);

export function planTeamUpdate(
  team: { school: string; sport: string; color: string | null; season?: string | null; cards?: TeamCard[]; schedule?: readonly ScheduleRow[] },
  saved: readonly SavedPlayer[],
  files: readonly ReadFile[],
  mode: UpdateMode,
  unread = 0,
): TeamUpdateResult {
  const otherTeam = files.filter((file) => aboutAnotherTeam(file, team));
  // A team with no players yet can start from its stats.
  const { files: usable, made } = saved.length
    ? { files: files.filter((file) => !otherTeam.includes(file)), made: false }
    : withRoster(files.filter((file) => !otherTeam.includes(file)));
  if (usable.length === 0) return { ok: false, code: otherTeam.length > 0 ? "other_team" : "nothing_usable" };

  const notes: string[] = made ? fromStatsNotes(usable.flatMap((file) => file.answer.players)) : [];
  const rosters = usable.filter((file) => file.answer.kinds.includes("roster") && file.answer.players.length > 0);
  const rosterFile = rosters[0];

  // The players: from the roster file (new roster, or added to), else as they are.
  let players: SavedPlayer[] = saved.map((player) => ({ ...player }));
  let rosterChanged = false;
  if (rosterFile) {
    rosterChanged = true;
    const read = rosterFile.answer.players;
    if (mode === "replace") {
      const used = new Set<number>();
      players = read.map((player) => {
        const i = matchFor(saved, player, used);
        if (i < 0) return fresh(player);
        used.add(i);
        return updated(saved[i], player);
      });
      const removed = saved.length - used.size;
      if (removed > 0)
        notes.push(
          removed === 1
            ? "One player from the old roster wasn't in the new one, so they were removed."
            : `${removed} players from the old roster weren't in the new one, so they were removed.`,
        );
    } else {
      let added = 0;
      for (const player of read) {
        const i = matchFor(players, player);
        if (i >= 0) players[i] = updated(players[i], player);
        else {
          players.push(fresh(player));
          added++;
        }
      }
      if (added === 0) notes.push("Everyone in that roster was already on the team. Their details were updated.");
    }
    if (rosters.length > 1)
      notes.push(`Only the first roster was used. ${rosters.length - 1 === 1 ? "The other one wasn't" : `The other ${rosters.length - 1} weren't`}.`);
    const unsure = read.filter((player) => player.unsure).length;
    if (unsure > 0) notes.push(unsure === 1 ? "One name was hard to read: check its spelling." : `${unsure} names were hard to read: check their spelling.`);
  }

  // Stats: every stats row on the player it belongs to. A player with new
  // season or career lines gets only the new ones of that scope; new game
  // lines join the saved ones.
  const newLines = new Map<number, PlayerLines>();
  const notOnTeam: StatRow[] = [];
  const asPlayers = players.map(asPlayer);
  for (const file of usable) {
    for (const table of file.answer.stats) {
      for (const row of table.rows) {
        const i = playerFor(asPlayers, row);
        if (i < 0) {
          notOnTeam.push(row);
          continue;
        }
        const lines = newLines.get(i) ?? noLines();
        addStatLine(lines, table, row);
        newLines.set(i, lines);
      }
    }
  }
  for (const [i, lines] of newLines) {
    const player = players[i];
    players[i] = {
      ...player,
      ...(lines.season_lines.length ? { season_lines: lines.season_lines, season_stats: null, stats_as_of: null } : {}),
      ...(lines.career_lines.length ? { career_lines: lines.career_lines } : {}),
      // A game already saved is replaced, the rest kept (a box score adds to a game log).
      ...(lines.game_lines.length ? { game_lines: mergeGameLines(player.game_lines, lines.game_lines) } : {}),
    };
  }
  // Hometowns, bats and throws, and each part of the board's own notes: replaced only when a file has it.
  const extras = playerExtras(asPlayers, usable);
  for (const [i, read] of extras) players[i] = { ...players[i], ...read, extra: keepParts(players[i].extra, read.extra ?? null) };
  for (const row of notOnTeam.slice(0, MAX_NOTES_PER_KIND)) {
    const who = [row.number ? `#${row.number}` : null, [row.first, row.last].filter(Boolean).join(" ")].filter(Boolean).join(" ");
    notes.push(`${who} is in the stats but not on the team.`);
  }
  if (notOnTeam.length > MAX_NOTES_PER_KIND) notes.push(`${notOnTeam.length - MAX_NOTES_PER_KIND} more names in the stats aren't on the team.`);

  // The schedule: a schedule file replaces it, a stats sheet's games add their scores to it.
  // Dates with no year take it from the file's own season, else the team's.
  const season = (file: ReadFile) => [file.answer.team.season, team.season].find((s) => s && /^\d{4}-\d{2}$/.test(s)) ?? currentSeason();
  const { schedule, gamesLeftOut } = scheduleFrom(usable, season, team.schedule);
  if (gamesLeftOut > 0)
    notes.push(`${gamesLeftOut === 1 ? "One game wasn't" : `${gamesLeftOut} games weren't`} saved to the schedule: the file didn't give a date.`);

  if (otherTeam.length > 0)
    notes.push(
      otherTeam.length === 1
        ? "One file looks like it's for another team, so it wasn't used."
        : `${otherTeam.length} files look like they're for another team, so they weren't used.`,
    );
  notes.push(...missedNotes(usable));
  if (unread > 0) notes.push(unread === 1 ? "One file couldn't be read." : `${unread} files couldn't be read.`);

  const statsChanged = newLines.size > 0;
  const { storylines, coach, cards: readCards } = teamNotes(usable);
  // The same for the team's boxes: a file's stats never take the coach's box away.
  const cards = readCards && cleanCards([...readCards, ...(team.cards ?? []).filter((card) => !readCards.some((read) => read.kind === card.kind))]);
  if (!rosterChanged && !statsChanged && schedule.length === 0 && !storylines && !coach && !cards && extras.size === 0) {
    // Stats for a team with no players yet can't go anywhere: a roster has to come first.
    return { ok: false, code: players.length === 0 ? "no_roster" : notOnTeam.length > 0 ? "other_team" : "nothing_usable" };
  }
  const color = team.color ? null : (usable.find((file) => file.answer.team.color)?.answer.team.color ?? null);
  return {
    ok: true,
    plan: {
      players: rosterChanged || statsChanged || extras.size > 0 ? players : null,
      schedule: schedule.length > 0 ? schedule : null,
      rosterChanged,
      statsChanged,
      color,
      storylines,
      coach,
      cards,
      notes,
    },
  };
}
