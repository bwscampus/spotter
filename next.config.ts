import { execSync } from "node:child_process";
import type { NextConfig } from "next";
import { securityHeaders } from "./lib/securityHeaders";

/**
 * The commit this build came from, shown on the home page and sent with
 * analytics as app_version. Railway sets RAILWAY_GIT_COMMIT_SHA; a local build
 * asks git; anything else says so rather than failing the build.
 */
function gitCommit(): string {
  const fromRailway = process.env.RAILWAY_GIT_COMMIT_SHA?.trim();
  if (fromRailway) return fromRailway;
  try {
    return execSync("git rev-parse HEAD", { stdio: ["ignore", "pipe", "ignore"] }).toString().trim();
  } catch {
    return "unknown";
  }
}

const nextConfig: NextConfig = {
  env: {
    NEXT_PUBLIC_GIT_COMMIT: gitCommit(),
    // "production" on Railway's production environment, "development" anywhere
    // else (lib/deployEnv.ts): only production writes analytics, crash reports
    // and shared game logs.
    NEXT_PUBLIC_DEPLOY_ENV: process.env.RAILWAY_ENVIRONMENT_NAME === "production" ? "production" : "development",
  },
  poweredByHeader: false,
  // unpdf bundles its own serverless build of PDF.js. Leaving it to the bundler
  // works, but keeping it external avoids Turbopack rewriting the inlined worker.
  serverExternalPackages: ["unpdf"],
  async redirects() {
    return [
      // The old sign-in page, /login, became /sign-in and /sign-up (build
      // phase 4). Old bookmarks and links keep working, and whatever else the
      // address carried (a booth invite to go back to) rides along. The more
      // particular rules come first: the first that matches wins.
      { source: "/login", has: [{ type: "query", key: "mode", value: "signup" }], destination: "/sign-up", permanent: false },
      { source: "/login", has: [{ type: "query", key: "error", value: "recovery" }], destination: "/forgot-password?expired=1", permanent: false },
      { source: "/login", destination: "/sign-in", permanent: false },
      // The old "About you" page became setup (build phase 5); the old "Set up
      // your next game" walk-through went with the old team editor (7b): Home's
      // checklist does that job now.
      { source: "/onboarding", destination: "/setup", permanent: false },
      { source: "/onboarding/game", destination: "/home", permanent: false },
      // The Cards preview was folded into the team page (build phase 7a). Stats
      // and a schedule are added through the upload now (7b), and shown on the
      // team page's tabs.
      { source: "/teams/:id/cards", destination: "/teams/:id", permanent: false },
      { source: "/teams/:id/stats", destination: "/teams/:id/upload", permanent: false },
      { source: "/teams/:id/schedule", destination: "/teams/:id?tab=schedule", permanent: false },
    ];
  },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: securityHeaders(process.env.NODE_ENV === "production"),
      },
    ];
  },
  experimental: {
    // With a proxy.ts present, Next buffers the request bodies it matches and
    // silently truncates anything past this limit. proxy.ts skips /api/*, so
    // uploads never pass through it; this is headroom if that ever changes.
    proxyClientMaxBodySize: "12mb",
  },
};

export default nextConfig;
