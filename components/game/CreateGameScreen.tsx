"use client";

import { useRouter } from "next/navigation";
import { useMemo } from "react";
import { startGame } from "@/app/(app)/games/start/actions";
import { MotionRoot } from "@/components/ds/MotionRoot";
import { useUploadTeam } from "@/components/onboarding/uploadTeam";
import type { GameTeam } from "@/lib/createGame";
import type { TeamPlayer } from "@/lib/sameNames";
import { SCHEDULE_ERRORS, localDate } from "@/lib/scheduleGame";
import { START_ERRORS } from "@/lib/startGame";
import { whyNotSaved } from "@/lib/whyNotSaved";
import type { StoryAbout, Storyline, StorylineSetup } from "@/lib/storylines/types";
import { CreateGame, type CreateGameActions } from "./CreateGame";

/** The address of a game choice: where a start that found the announcer signed out comes back to. */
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
  editing?: { id: string; startsAt: string; picks: string[]; storylines: StorylineSetup | null } | null;
}) {
  const router = useRouter();
  // Plain values, not `initial` itself: the server sends a new object on every refresh, and new actions would drop the names being loaded.
  const startHome = initial.home?.id;
  const startAway = initial.away?.id;
  const startNeutral = initial.neutral;
  const actions = useMemo<Omit<CreateGameActions, "addTeam">>(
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
      colorFor: async (teamId, color) => {
        try {
          const response = await fetch(`/api/teams/${encodeURIComponent(teamId)}`, {
            method: "PATCH",
            keepalive: true,
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ color }),
          });
          return response.ok;
        } catch {
          return false;
        }
      },
      schedule: async ({ home, away, neutral, startsAt, timeZone, picks, storylines }) => {
        let response: Response;
        try {
          response = await fetch(editing ? `/api/games/${encodeURIComponent(editing.id)}` : "/api/games", {
            method: editing ? "PATCH" : "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              homeId: home.id,
              awayId: away.id,
              neutral,
              startsAt: startsAt.toISOString(),
              timeZone,
              picks,
              storylines: storylines ?? {},
            }),
          });
        } catch {
          return { ok: false, error: await whyNotSaved(SCHEDULE_ERRORS.unreadable) };
        }
        const body = (await response.json().catch(() => null)) as { error?: string } | null;
        if (!response.ok) return { ok: false, error: body?.error ?? SCHEDULE_ERRORS.unreadable };
        router.push(`/games?scheduled=${encodeURIComponent(startsAt.toISOString())}`);
        return { ok: true };
      },
      // Storylines for the two teams picked, as of the game's day: a scheduled game's, else today.
      storylinesFor: async (homeId, awayId) => {
        const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone;
        const date = localDate(editing ? new Date(editing.startsAt) : new Date(), timeZone);
        const query = new URLSearchParams({ home: homeId, away: awayId, date, tz: timeZone });
        try {
          const response = await fetch(`/api/games/storylines?${query}`);
          const body = (await response.json().catch(() => null)) as { rows?: Storyline[]; abouts?: StoryAbout[] } | null;
          return response.ok && body?.rows && body.abouts ? { rows: body.rows, abouts: body.abouts } : null;
        } catch {
          return null;
        }
      },
      // A scheduled game, its teams unchanged, starts itself with the choices made here; otherwise the two teams picked start a new game.
      start: async (choice) => {
        const { picks, storylines } = choice;
        const same = editing && choice.home.id === startHome && choice.away.id === startAway && choice.neutral === startNeutral;
        const request = same
          ? { game: editing.id, picks, storylines }
          : {
              homeId: choice.home.id,
              awayId: choice.away.id,
              neutral: choice.neutral,
              timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
              picks,
              storylines,
            };
        try {
          const result = await startGame(request, `/games/new?${same ? new URLSearchParams({ game: editing.id }) : choiceQuery(choice)}`);
          if (!result.ok) return { ok: false, error: result.message };
          router.push(result.goTo);
          return { ok: true };
        } catch {
          return { ok: false, error: await whyNotSaved(START_ERRORS.unreadable) };
        }
      },
    }),
    [router, editing, startHome, startAway, startNeutral],
  );
  const addTeam = useUploadTeam();
  return (
    <MotionRoot>
      {/* Fresh on every visit (Next keeps a page's state for back and forward only), and whenever the address picks other teams. */}
      <CreateGame
        key={`${router.bfcacheId}:${editing?.id ?? ""}:${initial.home?.id ?? ""}:${initial.away?.id ?? ""}:${initial.neutral}`}
        teams={teams}
        initial={editing ? { ...initial, editing } : initial}
        actions={{ ...actions, addTeam }}
      />
    </MotionRoot>
  );
}
