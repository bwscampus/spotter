import type { NextConfig } from "next";
import { securityHeaders } from "./lib/securityHeaders";

// Next 16.4's own defaults for a new app (create-next-app): Cache Components,
// partial prefetching, and Tailwind through Turbopack's CSS loader. On top of
// them, the security headers every route carries (Production Standard API-4).
const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  poweredByHeader: false,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  async headers() {
    return [{ source: "/:path*", headers: securityHeaders(process.env.NODE_ENV === "production") }];
  },
};

export default nextConfig;
