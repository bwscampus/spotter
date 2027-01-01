"use client";

import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { namesOf, playerLabels, readWithEngine, secondsSince, type ReadFileResult } from "@/components/onboarding/uploadTeam";
import type { PlayerPatch, PlayerRow } from "@/lib/players";
import type { Storyline } from "@/lib/storylines/types";
import type { TeamNotes } from "@/lib/teamNotes";
import { startsFrom } from "@/lib/readTeams";
import type { RosterChanges } from "@/lib/teamUpdate";
import { notSent, OFFLINE, unreadNotes, whyNone, worthAgain } from "@/lib/uploadWhy";
import type { PlayerActions } from "./PlayersGrid";
import { TeamInfo, type SaveTeamNotes } from "./TeamInfo";
import { TeamPage, type TeamUpload } from "./TeamPage";

const NOT_SAVED = "That didn't save. Try again in a moment.";

/** Sends JSON to one of this team's routes; the route's own sentence when it says no. */
async function send(
  url: string,
  method: string,
  body?: unknown,
  keepalive = true,
): Promise<{ ok: true; value: unknown } | { ok: false; message: string; again?: boolean }> {
  try {
    // keepalive: an edit still saves when the page is left or reloaded right after it.
    const response = await fetch(url, {
      method,
      keepalive,
      headers: body === undefined ? undefined : { "Content-Type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const value = response.status === 204 ? null : await response.json().catch(() => null);
    if (!response.ok) return { ok: false, message: (value as { error?: string } | null)?.error ?? NOT_SAVED, again: response.status >= 500 };
    return { ok: true, value };
  } catch {
    return { ok: false, message: navigator.onLine ? NOT_SAVED : OFFLINE, again: true };
  }
}

/**
 * A team's own page wired to the server: each cell edit, add and delete saves
 * through /api/teams/[id]/players, and a dropped file is read by the upload
 * engine, then put on this team through /api/teams/[id]/upload. The color,
 * coach, storylines and team info save through /api/teams/[id].
 */
export function Team({
  teamId,
  team,
  title,
  players,
  notes: initialNotes,
  stories,
}: {
  teamId: string;
  /** Whose files these should be. */
  team: { school: string; sport: string };
  title: string;
  players: PlayerRow[];
  notes: TeamNotes;
  stories: readonly Storyline[];
}) {
  const router = useRouter();
  const base = `/api/teams/${encodeURIComponent(teamId)}`;
  const read = useRef<{ files: ReadFileResult[]; notes: string[]; startedAt: number } | null>(null);
  // An upload can bring new storylines or a coach: the editor starts again from what was saved.
  const [notes, setNotes] = useState({ value: initialNotes, version: 0 });

  const saveNotes: SaveTeamNotes = async (patch) => {
    const result = await send(base, "PATCH", patch);
    if (!result.ok) return result;
    const { color, coach, storylines, cards } = result.value as TeamNotes;
    return { ok: true, notes: { color, coach, storylines, cards } };
  };

  const actions: PlayerActions = {
    update: async (id: string, patch: PlayerPatch) => {
      const result = await send(`${base}/players/${encodeURIComponent(id)}`, "PATCH", { patch });
      // The storylines from the stats name players and their numbers.
      if (result.ok && (patch.stats || patch.last !== undefined)) router.refresh();
      return result.ok ? { ok: true } : result;
    },
    add: async (player, id) => {
      const result = await send(`${base}/players`, "POST", { player, id });
      if (!result.ok) return result;
      router.refresh();
      return { ok: true, player: (result.value as { player: PlayerRow }).player };
    },
    remove: async (id: string) => {
      const result = await send(`${base}/players/${encodeURIComponent(id)}`, "DELETE");
      if (result.ok) router.refresh();
      return result.ok ? { ok: true } : result;
    },
  };

  const upload: TeamUpload = {
    read: async ({ files, text, players: has, signal }) => {
      const startedAt = Date.now();
      const sent = await readWithEngine(files, text, signal);
      if (!sent.ok) return sent;
      const found = sent.files.filter((file): file is ReadFileResult => file.ok && file.kinds.length > 0);
      const names = namesOf(files);
      if (found.length === 0) return { ok: false, message: whyNone(sent.files, names, "team"), again: worthAgain(sent.files) };
      read.current = { files: found, notes: unreadNotes(sent.files, names), startedAt };
      if (!has) {
        // The first players of an empty team: from its roster, or from its stats if the person says so.
        const start = startsFrom(
          team,
          found.map((answer) => ({ index: answer.index, answer })),
        );
        return { ok: true, ask: start?.from === "stats" ? { kind: "stats", players: playerLabels(start.players) } : null };
      }
      if (!found.some((file) => file.kinds.includes("roster") && file.players.length > 0)) return { ok: true, ask: null };
      const look = await send(`${base}/upload`, "POST", { files: found, mode: "look" }, false);
      if (!look.ok) return look;
      return { ok: true, ask: { kind: "roster", changes: (look.value as { changes: RosterChanges }).changes } };
    },
    apply: async (mode) => {
      if (!read.current) return { ok: false, message: notSent() };
      // Not keepalive: the files' contents can be larger than a keepalive request may be.
      const result = await send(`${base}/upload`, "POST", { files: read.current.files, mode, seconds: secondsSince(read.current.startedAt) }, false);
      if (!result.ok) return result;
      const { notes: unread } = read.current;
      // What was read isn't needed once it's saved.
      read.current = null;
      const { players: saved, notes: said, team } = result.value as { players: PlayerRow[]; notes: string[]; team?: TeamNotes };
      if (team) setNotes((current) => ({ value: team, version: current.version + 1 }));
      // New stats or a new schedule give the team new storylines, worked out on the server.
      router.refresh();
      return { ok: true, players: saved, notes: [...said, ...unread] };
    },
  };

  return (
    <TeamPage
      title={title}
      players={players}
      actions={actions}
      upload={upload}
      teamInfo={<TeamInfo key={notes.version} initial={notes.value} stories={stories} save={saveNotes} />}
    />
  );
}
