"use server";

import { headers } from "next/headers";
import { readSession } from "@/lib/server/auth";
import { cleanAnswer, saveFeedback } from "@/lib/server/repo/feedback";

/**
 * A one-tap question's answer (SPEC, Usage Analytics), for the signed-in account only.
 * False when nothing was kept. Nothing about the answer is ever logged.
 */
export async function sendFeedback(question: unknown, answer: unknown, gameId: unknown = null): Promise<boolean> {
  try {
    if (question !== "hard" && question !== "upload") return false;
    const text = cleanAnswer(answer);
    const user = await readSession(await headers());
    if (!user?.approved || !text) return false;
    return await saveFeedback(user.id, question, text, typeof gameId === "string" ? gameId : null);
  } catch {
    console.error("feedback_not_saved");
    return false;
  }
}
