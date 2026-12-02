"use client";

import { useRouter } from "next/navigation";
import { RosterForm } from "@/components/onboarding/RosterForm";
import { useUploadTeam } from "@/components/onboarding/uploadTeam";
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

/**
 * The Teams tab wired to the server: the account's teams, Delete through
 * /api/teams/[id], and before there's a team, the drop box that makes one
 * (Jed, Dec 1), after which the list is read again.
 */
export function Teams({ teams, now }: { teams: TeamRow[]; now: number }) {
  const router = useRouter();
  const upload = useUploadTeam();
  return (
    <TeamsList
      teams={teams}
      now={now}
      onDelete={deleteTeam}
      empty={
        <RosterForm
          inTeams
          actions={{
            ...upload,
            finish: async () => {
              router.refresh();
              return { ok: true };
            },
          }}
        />
      }
    />
  );
}
