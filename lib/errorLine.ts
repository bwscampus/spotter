// =============================================================================
// One log line per server error (OPS-6, Dec 6): instrumentation.ts's
// onRequestError writes it to Railway's logs, where it can be searched by the
// request id Railway's edge gives every request (x-railway-request-id, also in
// Railway's HTTP logs).
//
// PRIVACY: the route's file pattern (/join/[token], never the address, which
// can carry a token), the method, the error's name, code and digest. Never its
// message, a header's value other than the request id, a query or a body: a
// database error's message can quote the row it refused.
// =============================================================================

export interface ErrorLine {
  at: string;
  level: "error";
  event: "request_error";
  request_id: string | null;
  method: string;
  route: string;
  kind: string;
  error: string;
  code: string | null;
  digest: string | null;
}

const SAFE = /^[\w.\-:/[\]()@]{1,120}$/;
const safe = (value: unknown): string | null => (typeof value === "string" && SAFE.test(value) ? value : null);

export function errorLine(
  err: unknown,
  request: { method: string; headers: Record<string, string | string[] | undefined> },
  context: { routePath: string; routeType: string },
  now = new Date(),
): ErrorLine {
  const header = request.headers["x-railway-request-id"];
  const fields = typeof err === "object" && err !== null ? (err as { name?: unknown; code?: unknown; digest?: unknown }) : {};
  return {
    at: now.toISOString(),
    level: "error",
    event: "request_error",
    request_id: safe(Array.isArray(header) ? header[0] : header),
    method: safe(request.method) ?? "?",
    route: safe(context.routePath) ?? "?",
    kind: safe(context.routeType) ?? "?",
    error: safe(fields.name) ?? (err instanceof Error ? "Error" : typeof err),
    code: safe(fields.code),
    digest: safe(fields.digest),
  };
}
