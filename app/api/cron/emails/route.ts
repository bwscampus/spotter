import { connection } from "next/server";
import { isCronRequest } from "@/lib/server/cronAuth";
import { runEmailJob } from "@/lib/server/emailJob";
import { NO_STORE } from "@/lib/server/request";

// =============================================================================
// The game-day email job's trigger (Jed, Dec 6: "a small scheduled service").
// Railway's "game-emails" cron service posts here every 10 minutes with
// Authorization: Bearer CRON_SECRET, and the app sends whatever is due
// (lib/server/emailJob.ts). Anyone else gets a 404, as if nothing were here.
// The answer is counts only.
// =============================================================================

export async function POST(request: Request) {
  await connection();
  if (!isCronRequest(request.headers.get("authorization"), process.env.CRON_SECRET)) {
    return Response.json({ ok: false }, { status: 404, headers: NO_STORE });
  }
  try {
    const result = await runEmailJob();
    return Response.json({ ok: true, ...result }, { headers: NO_STORE });
  } catch (error) {
    console.error(`[StatCast] email job failed (${(error as { code?: string })?.code ?? (error instanceof Error ? error.name : "threw")}).`);
    return Response.json({ ok: false }, { status: 500, headers: NO_STORE });
  }
}
