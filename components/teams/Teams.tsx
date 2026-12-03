"use client";

import { useRouter } from "next/navigation";
import { RosterForm, type RosterActions } from "@/components/onboarding/RosterForm";
import { useUploadTeam } from "@/components/onboarding/uploadTeam";
import type { Slot } from "@/lib/createGame";
import type { TeamRow } from "@/lib/teams";
import { TeamsList } from "./TeamsList";

/** Deletes a team for real. keepalive: it still goes when the page is being left. */
async function deleteTeam(id: string): Promise<boolean> {
  try {
    const response = await fetch(`/api/teams/${encodeURIComponent(id)}`, { method: "DELETE", keepalive: true });
    // Already gone counts as deleted.
    return response.ok || response.status === 404;
  } catch {
    return false;
  }
}

/** Arriving to make a team: from Create Game's "Upload a new team", the line it came from and what was already picked there (Jed, Dec 2); from Home's Create a team, no line. */
export type ForGame = { slot: Slot | null; query: string };

/**
 * The Teams tab wired to the server: the account's teams, Delete through
 * /api/teams/[id], and the drop box that makes a team: on its own before
 * there's a team (Jed, Dec 1), and under Create team after (Jed, Dec 2).
 * Opened from Create Game, the new team goes back into the line it came from.
 */
export function Teams({ teams, now, forGame }: { teams: TeamRow[]; now: number; forGame: ForGame | null }) {
  const router = useRouter();
  const upload = useUploadTeam();
  const actions = (close?: () => void): RosterActions => ({
    ...upload,
    finish: async () => {
      const made = upload.teamId();
      if (forGame?.slot && made) {
        const params = new URLSearchParams(forGame.query);
        params.set(forGame.slot, made);
        router.push(`/games/new?${params}`);
        return { ok: true };
      }
      close?.();
      router.refresh();
      return { ok: true };
    },
  });
  return (
    <TeamsList
      // Fresh on every visit, so Create Game's "Upload a new team" always lands on an open drop box.
      key={`${router.bfcacheId}:${forGame?.slot ?? ""}`}
      teams={teams}
      now={now}
      onDelete={deleteTeam}
      creating={forGame !== null}
      create={(close) => <RosterForm inTeams onCancel={close} actions={actions(close)} />}
      empty={<RosterForm inTeams actions={actions()} />}
    />
  );
}
