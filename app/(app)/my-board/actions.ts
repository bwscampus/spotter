"use server";

import { headers } from "next/headers";
import { readSession } from "@/lib/server/auth";
import { saveTemplate } from "@/lib/server/repo/templates";
import { SWITCHED_OFF_NOTE } from "@/lib/usage/limits";

export type KeepResult = { ok: true; sport: string } | { ok: false; message: string };

/**
 * Use this board (Jed, Dec 6: one each, free): saves the board the upload read,
 * replacing the one before, and makes it the board its sport opens with. The
 * template comes back from the page, so it's checked again here (cleanTemplate).
 */
export async function keepBoard(template: unknown): Promise<KeepResult> {
  try {
    const user = await readSession(await headers());
    if (!user) return { ok: false, message: "You're signed out. Sign in again, then use the board." };
    if (!user.approved) return { ok: false, message: SWITCHED_OFF_NOTE };
    const saved = await saveTemplate(user.id, template);
    if (!saved) return { ok: false, message: "That board couldn't be saved. Upload it again." };
    return { ok: true, sport: saved.sport };
  } catch {
    console.error("board_template_not_saved");
    return { ok: false, message: "Your board didn't save. Check your connection and try again." };
  }
}
