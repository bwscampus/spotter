// Pages anyone may open, signed in or not (V3's list in lib/supabase/proxy.ts,
// plus the password reset page). proxy.ts sends everyone else without a
// session cookie to /login.

const PUBLIC_EXACT = ["/", "/robots.txt", "/sitemap.xml"];
// /join and /booth-partner (Nov 15): an invite opened while signed out says so and offers sign-in, coming back after.
// /use-chrome (build phase 2): where the live board sends a browser it does not run in. It shows nothing private.
// /how-it-works and /demo (build phase 3): the new website. The demo runs on made-up teams and the browser's own speech recognition.
// /sign-in, /sign-up, /forgot-password and /check-email (build phase 4): the sign-in screens. /login only forwards to them.
const PUBLIC_PREFIXES = [
  "/login",
  "/sign-in",
  "/sign-up",
  "/forgot-password",
  "/check-email",
  "/auth",
  "/reset-password",
  "/privacy",
  "/terms",
  "/contact",
  "/join",
  "/booth-partner",
  "/use-chrome",
  "/how-it-works",
  "/demo",
];

export function isPublicPath(pathname: string): boolean {
  if (PUBLIC_EXACT.includes(pathname)) return true;
  return PUBLIC_PREFIXES.some((prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`));
}
