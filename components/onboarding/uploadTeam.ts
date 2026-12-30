"use client";

import { useRef } from "react";
import type { GameTeam } from "@/lib/createGame";
import { currentSeason, type FirstBoard } from "@/lib/firstBoard";
import type { FileResult } from "@/lib/upload/types";
import { withRoster } from "@/lib/rosterFromStats";
import type { RosterActions } from "./RosterForm";

export type ReadFileResult = Extract<FileResult, { ok: true }>;

export const READ_FAILED = "That didn't come through. Try again in a moment.";
const NO_ROSTER = "We couldn't find a roster in that file. A PDF, a photo, a spreadsheet or a Word file of the roster works best.";

/** Why nothing usable came back, in one plain line; `otherwise` when no file says why. */
export function whyNoRoster(files: FileResult[], otherwise = NO_ROSTER): string {
  const codes = files.flatMap((file) => (file.ok ? [] : [file.code]));
  if (codes.length === files.length && codes.length > 0) {
    if (codes.every((code) => code === "unsupported_type")) return "We can't read that kind of file. Try a PDF, a photo, a spreadsheet or a Word (.docx) file.";
    if (codes.every((code) => code === "file_too_large")) return "That file is over 20 MB. Try a smaller copy, or a photo of the roster.";
    if (codes.every((code) => code.startsWith("ai_"))) return "Reading files isn't working right now. Try again in a moment.";
  }
  if (files.some((file) => file.ok && file.schedule.length > 0) && files.every((file) => !file.ok || file.stats.length === 0))
    return "That's a schedule, so it doesn't have the players. Drop the team's roster or stats, and the schedule can go with it.";
  return otherwise;
}

/** Sends the files (or pasted text) to the upload engine: every file's answer, or why it didn't come through. */
export async function readWithEngine(files: File[], text: string | null): Promise<{ ok: true; files: FileResult[] } | { ok: false; message: string }> {
  const form = new FormData();
  for (const file of files) form.append("file", file);
  if (text) form.append("text", text);
  let response: Response;
  try {
    response = await fetch("/api/uploads/read", { method: "POST", body: form });
  } catch {
    return { ok: false, message: READ_FAILED };
  }
  const body = (await response.json().catch(() => null)) as { files?: FileResult[]; error?: string } | null;
  if (!response.ok || !body?.files) return { ok: false, message: body?.error ?? READ_FAILED };
  return { ok: true, files: body.files };
}

/** Whole seconds since a moment, for board_built; null when there wasn't one. */
export const secondsSince = (startedAt: number | undefined, now = Date.now()) =>
  startedAt === undefined ? null : Math.max(0, Math.round((now - startedAt) / 1000));

/**
 * Making a team from an upload, against the server: the files go to the
 * upload engine (/api/uploads/read), what it found stays in this page while
 * the person fills in anything the roster didn't say, then
 * /api/onboarding/first-team makes the team and answers its board. Used by
 * onboarding screen 3, by Teams, and by Create Game for the other team.
 */
export function useUploadTeam(): Pick<RosterActions, "read" | "build"> & { teamId: () => string | null; team: () => GameTeam | null } {
  const read = useRef<{ files: ReadFileResult[]; unread: number; startedAt: number } | null>(null);
  const made = useRef<GameTeam | null>(null);
  return {
    /** The team the last build made, for opening its page. */
    teamId: () => made.current?.id ?? null,
    /** The same team, as Create Game's lines show it. */
    team: () => made.current,
    read: async ({ files, text }) => {
      const startedAt = Date.now();
      const sent = await readWithEngine(files, text);
      if (!sent.ok) return sent;
      const body = sent;
      const found = body.files.filter((file): file is ReadFileResult => file.ok);
      const rosterFile = withRoster(found.map((answer) => ({ index: answer.index, answer })))
        .files.map(({ answer }) => answer as ReadFileResult)
        .find((file) => file.kinds.includes("roster") && file.players.length > 0);
      if (!rosterFile) return { ok: false, message: whyNoRoster(body.files) };
      read.current = { files: found, unread: body.files.length - found.length, startedAt };
      const team = rosterFile.team;
      return { ok: true, draft: { name: team.school, mascot: team.mascot, sport: team.sportCode, color: team.color, season: team.season ?? currentSeason() } };
    },
    build: async (team) => {
      let response: Response;
      try {
        response = await fetch("/api/onboarding/first-team", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          // seconds: from the drop to the board, for board_built (SPEC, Usage Analytics).
          body: JSON.stringify({ team, files: read.current?.files ?? [], unread: read.current?.unread ?? 0, seconds: secondsSince(read.current?.startedAt) }),
        });
      } catch {
        return { ok: false, message: READ_FAILED };
      }
      const body = (await response.json().catch(() => null)) as { ok?: boolean; board?: FirstBoard; teamId?: string; error?: string } | null;
      if (!response.ok || !body?.board) return { ok: false, message: body?.error ?? READ_FAILED };
      // What was read isn't needed once the team is saved.
      read.current = null;
      const { name: school, mascot, sport, season } = body.board;
      made.current = body.teamId ? { id: body.teamId, school, mascot, sport, season, color: team.color } : null;
      return { ok: true, board: body.board };
    },
  };
}
