import { cleanFacts, compose, type BoardFacts } from "@/lib/yourBoard/compose";
import type { BoardLayout } from "@/lib/yourBoard/layout";

export type BoardAnswer = { ok: true; facts: BoardFacts; layout: BoardLayout; notDone: string[] } | { ok: false; message: string };
/** `about`: the box it's on, or null for the whole board. */
export type BoardChange = { about: string | null; text: string };

const READ_FAILED = "That didn't come through. Try again in a moment.";

/**
 * Sends a board to be read, or read again with what to change: its layout, or
 * why not in one line. The file only ever lives in this tab, so a redo sends
 * it again; a design of ours has none.
 */
export async function readBoard(file: File | null, redo?: { facts: BoardFacts; changes: BoardChange[] }): Promise<BoardAnswer> {
  const form = new FormData();
  if (file) form.append("file", file);
  if (redo) form.append("text", JSON.stringify(redo));
  let response: Response;
  try {
    response = await fetch("/api/my-board/read", { method: "POST", body: form });
  } catch {
    return { ok: false, message: READ_FAILED };
  }
  const body = (await response.json().catch(() => null)) as { facts?: unknown; notDone?: unknown; error?: string } | null;
  const facts = response.ok ? cleanFacts(body?.facts) : null;
  const layout = facts && compose(facts);
  if (!facts || !layout) return { ok: false, message: body?.error ?? READ_FAILED };
  const notDone = Array.isArray(body?.notDone) ? body.notDone.filter((line): line is string => typeof line === "string") : [];
  return { ok: true, facts, layout, notDone };
}
