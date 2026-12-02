/**
 * Response headers for every route (Production Standard API-4), applied in
 * next.config.ts. Kept in its own file so a test can read them.
 *
 * Spotter needs two things a generic CSP would block:
 * - The Deepgram socket (wss) and its REST host, opened from the live screen.
 * - The microphone, so Permissions-Policy allows it for this origin only.
 *
 * Next injects inline bootstrap scripts, hence 'unsafe-inline' for scripts until
 * a nonce replaces it (tracked in docs/SECURITY-GAPS.md). React Refresh needs
 * 'unsafe-eval' in development only.
 *
 * Google sign-in (Better Auth, Dec 1) is a plain redirect to Google and back,
 * so it needs nothing here: no Google script, frame or popup.
 */

export function contentSecurityPolicy(isProduction: boolean): string {
  const scriptSrc = ["'self'", "'unsafe-inline'"];
  if (!isProduction) scriptSrc.push("'unsafe-eval'");

  return [
    "default-src 'self'",
    `script-src ${scriptSrc.join(" ")}`,
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob:",
    "font-src 'self'",
    "connect-src 'self' https://api.deepgram.com wss://api.deepgram.com",
    "frame-src 'none'",
    "worker-src 'self' blob:",
    "media-src 'self' blob:",
    "frame-ancestors 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "object-src 'none'",
  ].join("; ");
}

export function securityHeaders(isProduction: boolean): { key: string; value: string }[] {
  return [
    { key: "Content-Security-Policy", value: contentSecurityPolicy(isProduction) },
    { key: "Strict-Transport-Security", value: "max-age=15552000; includeSubDomains" },
    { key: "X-Frame-Options", value: "DENY" },
    { key: "X-Content-Type-Options", value: "nosniff" },
    { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
    // The live screen listens, so the microphone is allowed here and nowhere else.
    { key: "Permissions-Policy", value: "microphone=(self), camera=(), geolocation=(), payment=()" },
    // No popups reach back to this window (Google sign-in is a redirect).
    { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
  ];
}
