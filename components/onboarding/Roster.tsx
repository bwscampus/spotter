"use client";

import { useRouter } from "next/navigation";
import { skipRosterStep } from "@/app/(auth)/welcome/roster/actions";
import { RosterForm } from "./RosterForm";
import { useUploadTeam } from "./uploadTeam";
import { useLeave } from "./useLeave";

/**
 * Onboarding screen 3 wired to the server (useUploadTeam). Yes goes on to
 * `next`, Something's off to the new team's own page, each after the
 * screen's exit.
 */
export function Roster({ next }: { next: string }) {
  const router = useRouter();
  const [scope, leave] = useLeave();
  const upload = useUploadTeam();

  async function go(to: string) {
    await leave();
    router.replace(to);
  }

  return (
    <div ref={scope} className="flex w-full justify-center">
      <RosterForm
        actions={{
          ...upload,
          finish: async (how) => {
            // The team is already saved: Yes and Something's off only move on.
            if (how !== "skip") {
              const teamId = upload.teamId();
              await go(how === "fix" ? (teamId ? `/teams/${teamId}` : "/teams") : next);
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
