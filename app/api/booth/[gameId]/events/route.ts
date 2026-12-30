import type { BoothMessage } from "@/lib/booth/wire";
import { here, subscribe } from "@/lib/server/booth/bus";
import { requireApprovedUser } from "@/lib/server/auth";
import { boothRole } from "@/lib/server/repo/booth";
import { NO_STORE } from "@/lib/server/request";

// =============================================================================
// GET: one laptop's live connection to its booth (SPEC, Booth Partner
// Invite), as server-sent events: the other laptops' opens, who joined or
// left, whose mic is on, and the end. A stream down and two POSTs up (../opens
// and ../mic) are the whole relay. Only the host or a partner of the game; anyone else is a 404. A
// partner whose game is over, or who was removed, hears that once and the
// stream closes, so a reconnect after the fact still shows the pop-up.
// =============================================================================

/** A comment line this often, so no proxy takes the stream for dead. */
const HEARTBEAT_MS = 20_000;
/** The stream ends itself after this, and the browser opens a fresh one: nothing stays open for a day by mistake. */
const MAX_OPEN_MS = 10 * 60_000;

const notFound = () => Response.json({ code: "not_found", error: "Not found" }, { status: 404, headers: NO_STORE });

export async function GET(request: Request, ctx: RouteContext<"/api/booth/[gameId]/events">) {
  const gate = await requireApprovedUser();
  if (!gate.ok) return gate.response;
  const { gameId } = await ctx.params;
  const role = await boothRole(gate.user.id, gameId);
  if (!role) return notFound();
  const userId = gate.user.id;

  const encoder = new TextEncoder();
  let cleanup = () => {};
  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      let open = true;
      const write = (text: string) => {
        if (!open) return;
        try {
          controller.enqueue(encoder.encode(text));
        } catch {
          close();
        }
      };
      const send = (message: BoothMessage) => {
        write(`data: ${JSON.stringify(message)}\n\n`);
        // The game is over, or this partner is out: nothing more to hear.
        if (message.type === "ended" || (message.type === "removed" && role.role === "partner")) close();
      };
      let unsubscribe = () => {};
      const timers: { heartbeat?: ReturnType<typeof setInterval>; lifetime?: ReturnType<typeof setTimeout> } = {};
      function close() {
        if (!open) return;
        open = false;
        clearInterval(timers.heartbeat);
        clearTimeout(timers.lifetime);
        unsubscribe();
        request.signal.removeEventListener("abort", close);
        try {
          controller.close();
        } catch {
          // Already closed by the browser.
        }
      }
      cleanup = close;
      request.signal.addEventListener("abort", close);
      write("retry: 3000\n\n");
      if (role.state !== "on") {
        send(role.state === "removed" ? { type: "removed", by: role.host } : { type: "ended", by: role.host });
        return;
      }
      send({ type: "hello", ...here(gameId, userId) });
      unsubscribe = subscribe(gameId, userId, role.name, send);
      timers.heartbeat = setInterval(() => write(": keep-alive\n\n"), HEARTBEAT_MS);
      timers.lifetime = setTimeout(() => close(), MAX_OPEN_MS);
    },
    cancel() {
      cleanup();
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      // no-transform: compression leaves the stream alone, so every event goes out as it is written.
      "Cache-Control": "no-store, no-transform",
      "X-Accel-Buffering": "no",
      Connection: "keep-alive",
    },
  });
}
