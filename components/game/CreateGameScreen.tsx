"use client";

import { useRouter } from "next/navigation";
import { useMemo } from "react";
import { MotionRoot } from "@/components/ds/MotionRoot";
import type { GameTeam } from "@/lib/createGame";
import type { TeamPlayer } from "@/lib/sameNames";
import { SCHEDULE_ERRORS } from "@/lib/scheduleGame";
import { CreateGame, type CreateGameActions } from "./CreateGame";

/** The address of a game choice: Teams' Create team sends the announcer back here with it, and Start game goes on with it. */
export function choiceQuery(state: { home: GameTeam | null; away: GameTeam | null; neutral: boolean }): URLSearchParams {
  const params = new URLSearchParams();
  if (state.home) params.set("home", state.home.id);
  if (state.away) params.set("away", state.away.id);
  if (state.neutral) params.set("neutral", "1");
  return params;
}

/** Create Game wired to the server: team names from /api/teams/[id]/names, Schedule through /api/games. */
export function CreateGameScreen({ teams, initial }: { teams: GameTeam[]; initial: { home: GameTeam | null; away: GameTeam | null; neutral: boolean } }) {
  const router = useRouter();
  const actions = useMemo<CreateGameActions>(
    () => ({
      playersFor: async (teamId) => {
        try {
          const response = await fetch(`/api/teams/${encodeURIComponent(teamId)}/names`);
          const body = (await response.json().catch(() => null)) as { players?: TeamPlayer[] } | null;
          if (response.ok && body?.players) return body.players;
          // A team that's gone has no names to show; anything else is asked again.
          return response.status === 404 ? [] : null;
        } catch {
          return null;
        }
      },
      uploadHref: (slot, state) => {
        const params = choiceQuery(state);
        params.set("create", slot);
        return `/teams?${params}`;
      },
      schedule: async ({ home, away, neutral, startsAt, timeZone, picks }) => {
        let response: Response;
        try {
          response = await fetch("/api/games", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ homeId: home.id, awayId: away.id, neutral, startsAt: startsAt.toISOString(), timeZone, picks }),
          });
        } catch {
          return { ok: false, error: SCHEDULE_ERRORS.unreadable };
        }
        const body = (await response.json().catch(() => null)) as { error?: string } | null;
        if (!response.ok) return { ok: false, error: body?.error ?? SCHEDULE_ERRORS.unreadable };
        router.push(`/games?scheduled=${encodeURIComponent(startsAt.toISOString())}`);
        return { ok: true };
      },
      start: (choice) => router.push(`/games/start?${choiceQuery(choice)}`),
    }),
    [router],
  );
  return (
    <MotionRoot>
      {/* Fresh on every visit (Next keeps a page's state for back and forward only), and whenever the address picks other teams. */}
      <CreateGame
        key={`${router.bfcacheId}:${initial.home?.id ?? ""}:${initial.away?.id ?? ""}:${initial.neutral}`}
        teams={teams}
        initial={initial}
        actions={actions}
      />
    </MotionRoot>
  );
}
