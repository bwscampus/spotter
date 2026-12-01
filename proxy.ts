import { NextResponse, type NextRequest } from "next/server";
import { devPagesAllowed } from "@/lib/devPages";

// Runs before a route renders (Next 16's proxy, Node runtime). /dev pages (the
// styleguide) are a building tool: on production they don't exist. A check
// inside the page can't do this under Cache Components, because the page's
// static shell is already sent with a 200 before it runs.
//
// The matcher is /dev only. Keep /api out of it: a proxy makes Next buffer, and
// silently truncate, the request bodies it matches (docs/DEV_NOTES.md, traps).
export function proxy(_request: NextRequest) {
  if (devPagesAllowed(process.env)) return NextResponse.next();
  return new NextResponse("Not found", { status: 404, headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" } });
}

export const config = {
  matcher: ["/dev", "/dev/:path*"],
};
