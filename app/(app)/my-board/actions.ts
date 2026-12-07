"use server";

import { headers } from "next/headers";
import { MAX_BOARDS } from "@/lib/live/template";
import { readSession } from "@/lib/server/auth";
import { deleteBoard, listBoards, renameBoard, saveBoard, openWithBoard, type MyBoardRow } from "@/lib/server/repo/templates";
import { SWITCHED_OFF_NOTE } from "@/lib/usage/limits";

// Your boards (Jed, Dec 7): each answers the account's boards as they are now,
// or why not in one line. Everything from the page is checked again in the repo.

export type BoardsResult = { ok: true; boards: MyBoardRow[] } | { ok: false; message: string };

const NOT_SAVED = "That didn't save. Check your connection and try again.";
const GONE = "That board isn't in your account anymore. Reload the page.";

async function change(fn: (ownerId: string) => Promise<string | null>): Promise<BoardsResult> {
  try {
    const user = await readSession(await headers());
    if (!user) return { ok: false, message: "You're signed out. Sign in again, then try that again." };
    if (!user.approved) return { ok: false, message: SWITCHED_OFF_NOTE };
    const problem = await fn(user.id);
    return problem ? { ok: false, message: problem } : { ok: true, boards: await listBoards(user.id) };
  } catch {
    console.error("board_template_not_saved");
    return { ok: false, message: NOT_SAVED };
  }
}

/** Save board: keeps it under its name, and its sport's games open with it. */
export async function keepBoard(name: unknown, template: unknown): Promise<BoardsResult> {
  return change(async (owner) => {
    const saved = await saveBoard(owner, name, template);
    if (saved === "full") return `You have ${MAX_BOARDS} boards, the most an account can keep. Delete one first.`;
    return saved === "bad" ? "That board didn't save. Check its name, or upload the file again." : null;
  });
}

export async function openWith(id: string): Promise<BoardsResult> {
  return change(async (owner) => ((await openWithBoard(owner, String(id))) ? null : GONE));
}

export async function rename(id: string, name: unknown): Promise<BoardsResult> {
  return change(async (owner) => ((await renameBoard(owner, String(id), name)) ? null : "That name didn't save. Give the board a name of up to 60 letters."));
}

export async function remove(id: string): Promise<BoardsResult> {
  return change(async (owner) => ((await deleteBoard(owner, String(id))) ? null : GONE));
}
