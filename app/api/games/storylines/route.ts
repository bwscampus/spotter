import { requireApprovedUser } from "@/lib/server/auth";
import { storylinesFor } from "@/lib/server/repo/storylines";
import { NO_STORE } from "@/lib/server/request";
import { isTimeZone, localDate } from "@/lib/scheduleGame";

// =============================================================================
// Create Game's Storylines (Phase 5, Jed, Dec 4): the storylines two of the
// signed-in account's teams' uploads give, worked out in code, and who an
// announcer's own can be about.
//
//   GET /api/games/storylines?home=<id>&away=<id>[&date=YYYY-MM-DD][&tz=America/Chicago]
//
// `date` is the game's (games before it count as played); without one, today
// where the announcer is. Another account's team is a 404 (TECH_RULES 7).
// =============================================================================

const fail = (status: number, code: string, error: string) => Response.json({ ok: false, code, error }, { status, headers: NO_STORE });

export async function GET(request: Request) {
  const gate = await requireApprovedUser();
  if (!gate.ok) return gate.response;
  const params = new URL(request.url).searchParams;
  const home = params.get("home") ?? "";
  const away = params.get("away") ?? "";
  const tz = params.get("tz") ?? "";
  const timeZone = isTimeZone(tz) ? tz : "UTC";
  const given = params.get("date") ?? "";
  const date = /^\d{4}-\d{2}-\d{2}$/.test(given) && !Number.isNaN(Date.parse(given)) ? given : localDate(new Date(), timeZone);
  try {
    const found = await storylinesFor(gate.user.id, home, away, { date, timeZone });
    if (!found) return fail(404, "not_found", "One of those teams is gone.");
    return Response.json({ ok: true, ...found }, { headers: NO_STORE });
  } catch (error) {
    // Codes only in the log (TECH_RULES 4).
    console.error(`[StatCast] Storylines not read (${(error as { code?: string })?.code ?? "threw"}).`);
    return fail(500, "not_read", "That didn't load. Try again in a moment.");
  }
}
