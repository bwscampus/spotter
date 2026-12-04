"use client";

import { useRouter } from "next/navigation";
import { useMemo } from "react";
import { MotionRoot } from "@/components/ds/MotionRoot";
import type { GameTeam } from "@/lib/createGame";
import { GAME_LINKS } from "@/lib/gameLinks";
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
export function CreateGameScreen({
  teams,
  initial,
  editing = null,
}: {
  teams: GameTeam[];
  initial: { home: GameTeam | null; away: GameTeam | null; neutral: boolean };
  /** A scheduled game being changed: Schedule saves it in place (PATCH /api/games/[id]). */
  editing?: { id: string; startsAt: string; picks: string[] } | null;
}) {
  const router = useRouter();
  // Plain values, not `initial` itself: the server sends a new object on every refresh, and new actions would drop the names being loaded.
  const startHome = initial.home?.id;
  const startAway = initial.away?.id;
  const startNeutral = initial.neutral;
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
          response = await fetch(editing ? `/api/games/${encodeURIComponent(editing.id)}` : "/api/games", {
            method: editing ? "PATCH" : "POST",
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
      // A scheduled game, its teams unchanged, starts itself; otherwise the two teams picked start a new game.
      start: (choice) =>
        router.push(
          editing && choice.home?.id === startHome && choice.away?.id === startAway && choice.neutral === startNeutral
            ? GAME_LINKS.start(editing)
            : `/games/start?${choiceQuery(choice)}`,
        ),
    }),
    [router, editing, startHome, startAway, startNeutral],
  );
  return (
    <MotionRoot>
      {/* Fresh on every visit (Next keeps a page's state for back and forward only), and whenever the address picks other teams. */}
      <CreateGame
        key={`${router.bfcacheId}:${editing?.id ?? ""}:${initial.home?.id ?? ""}:${initial.away?.id ?? ""}:${initial.neutral}`}
        teams={teams}
        initial={editing ? { ...initial, editing } : initial}
        actions={actions}
      />
    </MotionRoot>
  );
}
