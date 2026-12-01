import { saveProfile } from "@/lib/server/repo/account";
import { badRequest, forUser, json, readJson } from "@/lib/server/route";
import { readProfileChange } from "@/lib/setup/choices";

// PATCH: what an account chose in setup (build phase 5): what to call them,
// their default board for football and basketball, and which side the home
// team sits on. Always the session's own account; the body names no one.
// Only the keys sent are changed, and each must be one of a short list.
export function PATCH(request: Request) {
  return forUser(request, async ({ user }) => {
    const read = await readJson(request, 1024);
    if (!read.ok) return read.response;
    const change = readProfileChange(read.body);
    if (!change) return badRequest();
    await saveProfile(user.id, change);
    return json({ ok: true });
  });
}
