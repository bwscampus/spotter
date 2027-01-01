"use client";

import { useRouter } from "next/navigation";
import { RosterForm, type RosterActions } from "@/components/onboarding/RosterForm";
import { useUploadTeam } from "@/components/onboarding/uploadTeam";
import type { TeamRow } from "@/lib/teams";
import { TeamsList } from "./TeamsList";

/** Deletes a team for real. keepalive: it still goes when the page is being left. */
async function deleteTeam(id: string): Promise<boolean | "live"> {
  try {
    const response = await fetch(`/api/teams/${encodeURIComponent(id)}`, { method: "DELETE", keepalive: true });
    // Its game was started since this page opened.
    if (response.status === 409) return "live";
    // Already gone counts as deleted.
    return response.ok || response.status === 404;
  } catch {
    return false;
  }
}

/**
 * The Teams tab wired to the server: the account's teams, Delete through
 * /api/teams/[id], and the drop box that makes a team: on its own before
 * there's a team (Jed, Dec 1), and under Add a team after (Jed, Dec 2).
 * `adding`: arriving from Home's "Add a team", with the box open.
 */
export function Teams({ teams, now, adding }: { teams: TeamRow[]; now: number; adding: boolean }) {
  const router = useRouter();
  const upload = useUploadTeam();
  const actions = (close?: () => void): RosterActions => ({
    ...upload,
    finish: async () => {
      close?.();
      router.refresh();
      return { ok: true };
    },
  });
  return (
    <TeamsList
      // Fresh on every visit, so Home's "Add a team" always lands on an open drop box.
      key={router.bfcacheId}
      teams={teams}
      now={now}
      onDelete={deleteTeam}
      creating={adding}
      create={(close) => <RosterForm inTeams onCancel={close} actions={actions(close)} />}
      empty={<RosterForm inTeams actions={actions()} />}
    />
  );
}
