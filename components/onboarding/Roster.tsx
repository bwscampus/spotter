"use client";

import { useRouter } from "next/navigation";
import { useRef } from "react";
import { skipRosterStep } from "@/app/(auth)/welcome/roster/actions";
import { currentSeason, type FirstBoard } from "@/lib/firstBoard";
import type { FileResult } from "@/lib/upload/types";
import { RosterForm } from "./RosterForm";
import { useLeave } from "./useLeave";

type ReadFileResult = Extract<FileResult, { ok: true }>;

const READ_FAILED = "That didn't come through. Try again in a moment.";
const NO_ROSTER = "We couldn't find a roster in that file. A PDF, a photo of the roster or a spreadsheet works best.";

/** Why nothing usable came back, in one plain line. */
function whyNoRoster(files: FileResult[]): string {
  const codes = files.flatMap((file) => (file.ok ? [] : [file.code]));
  if (codes.length === files.length && codes.length > 0) {
    if (codes.every((code) => code === "unsupported_type")) return "We can't read that kind of file. Try a PDF, a photo, a spreadsheet or a CSV.";
    if (codes.every((code) => code === "file_too_large")) return "That file is over 20 MB. Try a smaller copy, or a photo of the roster.";
    if (codes.every((code) => code.startsWith("ai_"))) return "Reading files isn't working right now. Try again in a moment.";
  }
  return NO_ROSTER;
}

/**
 * Onboarding screen 3 wired to the server: the files go to the upload engine
 * (/api/uploads/read), what it found stays in this page while the person
 * fills in anything the roster didn't say, then /api/onboarding/first-team
 * makes the team and answers its board. Yes goes on to `next`, Something's
 * off to Teams (Jed, Dec 1: the team page comes later), each after the
 * screen's exit.
 */
export function Roster({ next }: { next: string }) {
  const router = useRouter();
  const [scope, leave] = useLeave();
  const read = useRef<{ files: ReadFileResult[]; unread: number } | null>(null);

  async function go(to: string) {
    await leave();
    router.replace(to);
  }

  return (
    <div ref={scope} className="flex w-full justify-center">
      <RosterForm
        actions={{
          read: async ({ files, text }) => {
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
            const found = body.files.filter((file): file is ReadFileResult => file.ok);
            const rosterFile = found.find((file) => file.kinds.includes("roster") && file.players.length > 0);
            if (!rosterFile) return { ok: false, message: whyNoRoster(body.files) };
            read.current = { files: found, unread: body.files.length - found.length };
            const team = rosterFile.team;
            return { ok: true, draft: { name: team.school, mascot: team.mascot, sport: team.sportCode, season: team.season ?? currentSeason() } };
          },
          build: async (team) => {
            let response: Response;
            try {
              response = await fetch("/api/onboarding/first-team", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ team, files: read.current?.files ?? [], unread: read.current?.unread ?? 0 }),
              });
            } catch {
              return { ok: false, message: READ_FAILED };
            }
            const body = (await response.json().catch(() => null)) as { ok?: boolean; board?: FirstBoard; error?: string } | null;
            if (!response.ok || !body?.board) return { ok: false, message: body?.error ?? READ_FAILED };
            // What was read isn't needed once the team is saved.
            read.current = null;
            return { ok: true, board: body.board };
          },
          finish: async (how) => {
            // The team is already saved: Yes and Something's off only move on.
            if (how !== "skip") {
              await go(how === "fix" ? "/teams" : next);
              return { ok: true };
            }
            try {
              const result = await skipRosterStep(next);
              if (!result.ok) return { ok: false };
              await go(result.goTo);
              return { ok: true };
            } catch {
              return { ok: false };
            }
          },
        }}
      />
    </div>
  );
}
