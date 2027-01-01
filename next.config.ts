import type { NextConfig } from "next";
import { securityHeaders } from "./lib/securityHeaders";

// Next 16.4's own defaults for a new app (create-next-app): Cache Components,
// partial prefetching, and Tailwind through Turbopack's CSS loader. On top of
// them, the security headers every route carries (Production Standard API-4).
// The site's own host (testrun2: test.thestatcast.com). Server actions accept
// a request only when its Origin matches the forwarded host; behind Railway's
// edge and Cloudflare that pair isn't guaranteed, so the site's own address is
// named as allowed. Nothing else is, so the CSRF check still holds.
function appHost(): string[] {
  try {
    return process.env.APP_URL ? [new URL(process.env.APP_URL).host] : [];
  } catch {
    return [];
  }
}

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  poweredByHeader: false,
  experimental: {
    serverActions: { allowedOrigins: appHost() },
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  async redirects() {
    return [
      // The mic check is gone (Jed, Dec 6): an old Mic check link or bookmark opens the game's test board.
      { source: "/games/:id/mic-check", destination: "/games/:id/test-board", permanent: false },
      // So is the practice step (Jed, Dec 31): its old address goes to the roster, and proxy.ts on from there.
      { source: "/welcome/practice", destination: "/welcome/roster", permanent: false },
      // What people type by hand to sign in or make an account: one page does both.
      { source: "/:guess(login|log-in|signin|signup|sign-up|register)", destination: "/sign-in", permanent: false },
    ];
  },
  async headers() {
    return [{ source: "/:path*", headers: securityHeaders(process.env.NODE_ENV === "production") }];
  },
};

export default nextConfig;
