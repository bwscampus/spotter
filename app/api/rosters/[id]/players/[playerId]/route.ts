import { setPronunciations } from "@/lib/server/repo/rosters";
import { badRequest, forUser, json, notFound, readJson, UUID } from "@/lib/server/route";
import { MAX_PRONUNCIATION, readPronunciations } from "@/lib/teams/detail";

type Params = { params: Promise<{ id: string; playerId: string }> };

// PATCH { pronunciation }: one player's pronunciation box, typed on the team
// page (build phase 7): every way to say the name, comma separated, which
// replaces the ones saved. The team and the player must both be the signed-in
// account's: a foreign id is a 404. An empty box clears them. Never logged.
export function PATCH(request: Request, { params }: Params) {
  return forUser(request, async ({ user }) => {
    const { id, playerId } = await params;
    if (!UUID.test(id) || !UUID.test(playerId)) return notFound();
    const read = await readJson(request, 1024);
    if (!read.ok) return read.response;
    const body = read.body as { pronunciation?: unknown } | null;
    if (!body || Object.keys(body).length !== 1 || typeof body.pronunciation !== "string") return badRequest();
    const pronunciations = readPronunciations(body.pronunciation);
    if (pronunciations === null) return badRequest(`A pronunciation can be at most ${MAX_PRONUNCIATION} characters.`);
    if (!(await setPronunciations(user.id, id, playerId, pronunciations))) return notFound();
    return json({ ok: true, pronunciations });
  });
}
