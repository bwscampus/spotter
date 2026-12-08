import { requireApprovedUser } from "@/lib/server/auth";
import { getRecap } from "@/lib/server/repo/recap";
import { NO_STORE } from "@/lib/server/request";
import { csvFileName, playersCsv } from "@/lib/recap/csv";

// =============================================================================
// The players spreadsheet (SPEC, Post-Game Screen; Jed, Dec 6: "CSV"): one row
// per player with the counts End game saved (0052). The owner's own ended
// game only: another account's, a live one, or one ended before recaps were
// kept is a 404 (TECH_RULES 7). What the mic heard is built in the browser.
// =============================================================================

export async function GET(_request: Request, ctx: RouteContext<"/api/games/[id]/log.csv">) {
  const gate = await requireApprovedUser();
  if (!gate.ok) return gate.response;
  const { id } = await ctx.params;
  try {
    const recap = await getRecap(gate.user.id, id);
    if (!recap || !recap.view.saved) return new Response("Not found", { status: 404, headers: { "Content-Type": "text/plain; charset=utf-8", ...NO_STORE } });
    return new Response(playersCsv(recap.counted), {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="${csvFileName(recap.view.gameDate, "players")}"`,
        "X-Content-Type-Options": "nosniff",
        ...NO_STORE,
      },
    });
  } catch {
    console.error("[StatCast] Game log not read.");
    return new Response("Something went wrong. Try again in a moment.", { status: 500, headers: { "Content-Type": "text/plain; charset=utf-8", ...NO_STORE } });
  }
}
