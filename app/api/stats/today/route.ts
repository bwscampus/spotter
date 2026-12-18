import { connection } from "next/server";
import { isCronRequest } from "@/lib/server/cronAuth";
import { queryOne } from "@/lib/server/db";
import { NO_STORE } from "@/lib/server/request";

// =============================================================================
// GET /api/stats/today: today's three numbers for Jed's Mac widget (Jed, Dec 18).
// Today means midnight to now in America/Los_Angeles. Games are games called:
// ended today, not a booth partner's copy (Jed, Dec 18).
//
// Door: "Authorization: Bearer <STATS_TOKEN>", checked like the cron door
// (lib/server/cronAuth.ts). No token set, a short one, or a wrong one answers 404.
//
// PRIVACY: three counts and a date. No ids, emails, names or events.
// TECH_RULES 7: reads every account, as counts only (see the exception line).
// =============================================================================

interface TodayRow {
  day: string;
  signups: number;
  games: number;
  visitors: number;
}

export async function GET(request: Request) {
  await connection();
  if (!isCronRequest(request.headers.get("authorization"), process.env.STATS_TOKEN)) {
    return new Response(null, { status: 404, headers: NO_STORE });
  }
  try {
    const row = await queryOne<TodayRow>(
      `with today as (
         select date_trunc('day', now() at time zone 'America/Los_Angeles') at time zone 'America/Los_Angeles' as start
       )
       select (now() at time zone 'America/Los_Angeles')::date::text as day,
              (select count(*)::int from users u where u.created_at >= today.start) as signups,
              (select count(*)::int from called_games g
                where g.status = 'ended' and g.ended_at >= today.start and not g.booth_guest) as games,
              (select count(distinct e.session_id)::int from app_events e
                where e.env = 'production' and e.name = 'home_viewed' and e.at >= today.start) as visitors
         from today`,
    );
    return Response.json(row, { headers: NO_STORE });
  } catch (error) {
    console.error(`[StatCast] stats widget query failed (${(error as { code?: string })?.code ?? (error instanceof Error ? error.name : "threw")}).`);
    return Response.json({ ok: false }, { status: 503, headers: NO_STORE });
  }
}
