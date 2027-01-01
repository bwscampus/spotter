"use client";

import { useRef } from "react";
import type { GameTeam } from "@/lib/createGame";
import { currentSeason, type FirstBoard } from "@/lib/firstBoard";
import { sortTeams, teamLabel, type ReadTeam } from "@/lib/readTeams";
import type { ReadFile } from "@/lib/upload/problems";
import type { FileResult, Player } from "@/lib/upload/types";
import { MAX_FILE_BYTES, MAX_FILES, MAX_TEXT_CHARS, MAX_TOTAL_BYTES, TEXT_TOO_LONG, TOO_BIG_TOGETHER, TOO_MANY_FILES } from "@/lib/uploadLimits";
import { notSent, unreadNotes, whyNone, worthAgain } from "@/lib/uploadWhy";
import type { RosterActions } from "./RosterForm";

export type ReadFileResult = Extract<FileResult, { ok: true }>;

/** `again`: the same files could work next time, so they can be sent again as they are. */
export type ReadFailure = { ok: false; message: string; again?: boolean };

/**
 * Sends the files (or pasted text) to the upload engine: every file's answer,
 * or why it didn't come through. What's too big is said here, not after
 * minutes of sending it.
 */
export async function readWithEngine(
  files: File[],
  text: string | null,
  /** Cancel, while it's being read. */
  signal?: AbortSignal,
): Promise<{ ok: true; files: FileResult[] } | ReadFailure> {
  if (files.length > MAX_FILES) return { ok: false, message: TOO_MANY_FILES };
  if ((text?.length ?? 0) > MAX_TEXT_CHARS) return { ok: false, message: TEXT_TOO_LONG };
  const fits = files.filter((file) => file.size <= MAX_FILE_BYTES);
  if (fits.reduce((sum, file) => sum + file.size, 0) > MAX_TOTAL_BYTES) return { ok: false, message: TOO_BIG_TOGETHER };
  if (files.length > 0 && fits.length === 0) return { ok: true, files: files.map((_, index) => tooLarge(index)) };
  const form = new FormData();
  for (const file of fits) form.append("file", file);
  if (text) form.append("text", text);
  let response: Response;
  try {
    response = await fetch("/api/uploads/read", { method: "POST", body: form, signal });
  } catch {
    return { ok: false, message: notSent(), again: true };
  }
  const body = (await response.json().catch(() => null)) as { files?: FileResult[]; error?: string } | null;
  if (!response.ok || !body?.files) return { ok: false, message: body?.error ?? notSent(), again: response.status >= 500 || response.status === 401 };
  // Each answer back in its file's place.
  const answers = [...body.files];
  return {
    ok: true,
    files: files.length > 0 ? files.map((file, index) => ({ ...(fits.includes(file) ? answers.shift()! : tooLarge(index)), index })) : answers,
  };
}

const tooLarge = (index: number): FileResult => ({ index, ok: false, source: null, code: "file_too_large" });

/** The files' names, for saying which one had trouble. They stay in this page: the server never gets them. */
export const namesOf = (files: readonly File[]) => files.map((file) => file.name);

/** Whole seconds since a moment, for board_built; null when there wasn't one. */
export const secondsSince = (startedAt: number | undefined, now = Date.now()) =>
  startedAt === undefined ? null : Math.max(0, Math.round((now - startedAt) / 1000));

/** "#4 Corwin Ellsworth", as the page lists the players it found. */
export const playerLabels = (players: readonly Pick<Player, "number" | "first" | "last">[]) =>
  players.map(({ number, first, last }) => [number === null ? null : `#${number}`, first, last].filter(Boolean).join(" "));

/** What tells this team from the others in the upload: its name, its level or season when two share one, or who's on it. */
function labelOf(one: ReadTeam, all: readonly ReadTeam[]): string {
  const name = teamLabel(one.team);
  if (!name) return `A team it doesn't name, with ${playerLabels(one.players)[0]}`;
  const twins = all.filter((other) => teamLabel(other.team) === name);
  if (twins.length < 2) return name;
  const { level, season } = one.team;
  const more = [level === "jv" ? "JV" : level === "other" ? null : level, season].filter(Boolean).join(", ");
  return `${name}, ${more || `with ${playerLabels(one.players)[0]}`}`;
}

/**
 * Making teams from an upload, against the server: the files go to the upload
 * engine (/api/uploads/read), what it found stays in this page while the
 * person fills in anything the roster didn't say, then
 * /api/onboarding/first-team makes each team and answers its board. Used by
 * onboarding screen 3, by Teams, and by Create Game for the other team.
 */
export function useUploadTeam(): Pick<RosterActions, "read" | "build"> & { teamId: () => string | null; teams: () => GameTeam[]; forget: () => void } {
  const read = useRef<{ teams: ReadTeam[]; left: ReadFile[]; notes: string[]; startedAt: number; fresh: boolean } | null>(null);
  const made = useRef<GameTeam[]>([]);
  return {
    /** The team the last build made, for opening its page. */
    teamId: () => made.current.at(-1)?.id ?? null,
    /** The teams made since the last `forget`, from one upload or several, as Create Game's lines show them. */
    teams: () => made.current,
    forget: () => {
      made.current = [];
    },
    read: async ({ files, text, signal }) => {
      const startedAt = Date.now();
      const sent = await readWithEngine(files, text, signal);
      if (!sent.ok) return sent;
      const names = namesOf(files);
      const found = sent.files.filter((file): file is ReadFileResult => file.ok);
      const { teams, left } = sortTeams(found.map((answer) => ({ index: answer.index, answer })));
      if (teams.length === 0) return { ok: false, message: whyNone(sent.files, names, "roster"), again: worthAgain(sent.files) };
      read.current = { teams, left, notes: unreadNotes(sent.files, names), startedAt, fresh: true };
      return {
        ok: true,
        teams: teams.map((one) => ({
          label: labelOf(one, teams),
          from: one.from,
          players: playerLabels(one.players),
          draft: {
            name: one.team.school,
            mascot: one.team.mascot,
            sport: one.team.sportCode,
            color: one.team.color,
            season: one.team.season ?? currentSeason(),
          },
        })),
      };
    },
    build: async (team, which) => {
      const from = read.current;
      if (!from) return { ok: false, message: notSent() };
      // The first team an upload makes answers for what nobody could use.
      const first = from.fresh;
      const files = [...from.teams[which].files, ...(first ? from.left : [])].map(({ index, answer }) => ({ ...answer, index, ok: true }));
      let response: Response;
      try {
        response = await fetch("/api/onboarding/first-team", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          // seconds: from the drop to the board, for board_built (SPEC, Usage Analytics).
          body: JSON.stringify({ team, files, seconds: secondsSince(from.startedAt) }),
        });
      } catch {
        return { ok: false, message: notSent() };
      }
      const body = (await response.json().catch(() => null)) as { ok?: boolean; board?: FirstBoard; teamId?: string; error?: string } | null;
      if (!response.ok || !body?.board) return { ok: false, message: body?.error ?? notSent() };
      from.fresh = false;
      const { name: school, mascot, sport, season } = body.board;
      if (body.teamId) made.current = [...made.current, { id: body.teamId, school, mascot, sport, season, color: team.color }];
      return { ok: true, board: { ...body.board, notes: [...body.board.notes, ...(first ? from.notes : [])] } };
    },
  };
}
