import { MAX_FILE_BYTES } from "@/lib/uploadLimits";
import { notSent } from "@/lib/uploadWhy";
import { cleanFacts, compose } from "@/lib/yourBoard/compose";
import { cleanLayout, type BoardLayout } from "@/lib/yourBoard/layout";

export type BoardAnswer = { ok: true; layout: BoardLayout; notDone: string[] } | { ok: false; message: string };
/** `box`: the number of the box it's on (lib/yourBoard/edit.ts), or null for the whole board; `about`: what that box is, in words. */
export type BoardChange = { box: number | null; about: string | null; text: string };

/** Said before it's sent, not after minutes of sending it. */
const TOO_LARGE = "That file is over 20 MB. Drop a smaller copy, or a photo of your board.";

async function send(form: FormData): Promise<{ ok: true; body: Record<string, unknown> } | { ok: false; message: string }> {
  let response: Response;
  try {
    response = await fetch("/api/my-board/read", { method: "POST", body: form });
  } catch {
    return { ok: false, message: notSent() };
  }
  const body = (await response.json().catch(() => null)) as Record<string, unknown> | null;
  return response.ok && body ? { ok: true, body } : { ok: false, message: typeof body?.error === "string" ? body.error : notSent() };
}

/** Sends an old board to be read: its layout, or why not in one line. */
export async function readBoard(file: File): Promise<BoardAnswer> {
  if (file.size > MAX_FILE_BYTES) return { ok: false, message: TOO_LARGE };
  const form = new FormData();
  form.append("file", file);
  const answer = await send(form);
  if (!answer.ok) return answer;
  const facts = cleanFacts(answer.body.facts);
  const layout = facts && compose(facts);
  return layout ? { ok: true, layout, notDone: [] } : { ok: false, message: notSent() };
}

/** Sends a board with what to change on it. The file only ever lives in this tab, so it goes along when there is one, to show what they mean. */
export async function changeBoard(file: File | null, layout: BoardLayout, changes: BoardChange[]): Promise<BoardAnswer> {
  const form = new FormData();
  if (file) form.append("file", file);
  form.append("text", JSON.stringify({ layout, changes }));
  const answer = await send(form);
  if (!answer.ok) return answer;
  const next = cleanLayout(answer.body.layout);
  const { notDone } = answer.body;
  return next
    ? { ok: true, layout: next, notDone: Array.isArray(notDone) ? notDone.filter((line): line is string => typeof line === "string") : [] }
    : { ok: false, message: notSent() };
}
