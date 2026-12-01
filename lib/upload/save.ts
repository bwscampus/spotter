"use client";

import { track } from "@/lib/analytics/track";
import { api } from "@/lib/apiClient";
import { carryOverFromSaved, mergeTeam, savedRosterProps, savedRow, toSaveArgs, type EditorRow, type TeamDraft } from "@/lib/rosters/editor";
import type { LoadedRoster } from "@/lib/rosters/loadRosters";
import { teamKey } from "@/lib/rosters/teamKey";
import { toScheduleSaveBody } from "@/lib/schedule/review";
import type { ScheduleDraft } from "@/lib/schedule/normalize";

// =============================================================================
// Saving the upload (design: T-Upload, Save team). The team, its players,
// their pronunciations, starters and season stats go in one save_roster call,
// so they all save or none do. A schedule that was read goes after, to the
// team the save made.
//
// A new team with the same school, sport, gender, level and season as one
// already saved updates that one, and its players keep what they had
// (pronunciations, how the mic hears them, facts, spotting), as the old editor
// did (audit, Nov 1).
// =============================================================================

export type SaveOutcome = { ok: true; id: string; scheduleSaved: boolean } | { ok: false; message: string };

export async function saveUpload(input: {
  team: TeamDraft;
  rows: EditorRow[];
  rosterId: string | null;
  /** The schedule rows to save, or null when no schedule was read. */
  schedule: ScheduleDraft[] | null;
  /** When the first file was read, for prep.roster_saved's timing. */
  startedAt: number;
}): Promise<SaveOutcome> {
  let { team, rows } = input;
  let id = input.rosterId;

  if (!id) {
    const lookup = await api<{ id: string | null }>("GET", `/api/rosters?key=${encodeURIComponent(teamKey(team))}`);
    if (lookup.ok && lookup.data.id) {
      const existing = await api<LoadedRoster>("GET", `/api/rosters/${encodeURIComponent(lookup.data.id)}`);
      if (!existing.ok) return { ok: false, message: "Couldn't read your saved team to keep its pronunciations. Check the connection and try again." };
      team = mergeTeam(team, existing.data.team);
      rows = carryOverFromSaved(
        rows,
        existing.data.players.map(({ player, season }) => savedRow(player, season)),
      );
      id = lookup.data.id;
    }
  }

  const saved = await api<{ id: string }>("PUT", "/api/rosters", toSaveArgs(team, rows, id));
  if (!saved.ok || typeof saved.data.id !== "string") {
    // save_roster's own messages are written for the announcer ("Pick a sport before saving.").
    return { ok: false, message: (!saved.ok && saved.error) || "Couldn't save the team. Try again." };
  }
  track("prep.roster_saved", savedRosterProps(rows, [], input.startedAt, Date.now()));

  let scheduleSaved = true;
  if (input.schedule) {
    const body = toScheduleSaveBody(input.schedule);
    const result = await api<{ saved: number }>("PUT", `/api/rosters/${encodeURIComponent(saved.data.id)}/schedule`, body);
    scheduleSaved = result.ok && result.data.saved === body.games.length;
  }
  return { ok: true, id: saved.data.id, scheduleSaved };
}
