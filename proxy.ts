import { NextResponse, type NextRequest } from "next/server";
import { devPagesAllowed } from "@/lib/devPages";
import { visitorFromHeaders } from "@/lib/device";
import {
  ADMIN_CODES_PATH,
  CANT_CHECK_PATH,
  CONTINUE_ON_LAPTOP_PATH,
  SIGN_IN_PATH,
  USE_CHROME_PATH,
  WELCOME_PATHS,
  isWelcomePath,
  needsSignIn,
  needsSupportedBrowser,
  safeNext,
  signInHref,
  welcomeHref,
  type WelcomeStep,
} from "@/lib/nav";
import { readSession } from "@/lib/server/auth";
import { isCodesAdmin } from "@/lib/server/adminEmails";
import type { SessionUser } from "@/lib/server/session";

// Runs before a route renders (Next 16's proxy, Node runtime). Pages are gated
// here, not inside them: under Cache Components a page's static shell is sent
// with a 200 before a check inside it could run (docs/DEV_NOTES.md, traps).
//
// - /dev (the styleguide): a building tool, so on production it doesn't exist.
// - Signed-in pages: a visitor with no valid session goes to sign-in, then
//   back to the page they asked for. The session is checked against the
//   database, not just the cookie's presence. When the database can't be
//   asked, nobody gets in, and the page says so (/cant-check).
// - /sign-in, when already signed in: straight on to where they were going.
// - Onboarding: a laptop that hasn't answered or skipped the onboarding
//   screens sees the one that's due first (/welcome, then
//   /welcome/how-heard), then the page it asked for. Phones don't (Jed, Dec 2:
//   they see them on the laptop). Once done, both send them straight on.
// - Firefox and other laptop browsers: "Use Chrome or Edge" instead of sign-in
//   and the app (lib/device.ts). Public pages stay readable for everyone.
//
// The matcher never includes /api: a proxy makes Next buffer, and silently
// truncate, the request bodies it matches (docs/DEV_NOTES.md, traps).

const welcomePathFor = (step: WelcomeStep) => WELCOME_PATHS[step];

const NO_STORE = { "Cache-Control": "no-store" };

/** "unknown" when the database can't be asked. That never lets anyone in. */
async function sessionOf(request: NextRequest): Promise<SessionUser | null | "unknown"> {
  try {
    return await readSession(request.headers);
  } catch {
    return "unknown";
  }
}

/** The page at one of our own addresses, shown at the address that was asked for. */
function inPlace(request: NextRequest, path: string): NextResponse {
  const response = NextResponse.rewrite(new URL(path, request.url));
  response.headers.set("Cache-Control", "no-store");
  return response;
}

/**
 * A 307 to a path on this site. Next's proxy needs an absolute address. Behind
 * Railway, request.url's host is the container's localhost (docs/DEV_NOTES.md,
 * traps), so the site's own APP_URL (required there, https) is the base; on a
 * laptop without it, the request's origin.
 */
function redirect(request: NextRequest, path: string): NextResponse {
  const base = process.env.APP_URL?.trim() || request.nextUrl.origin;
  const response = NextResponse.redirect(new URL(path, base), 307);
  response.headers.set("Cache-Control", "no-store");
  return response;
}

export async function proxy(request: NextRequest): Promise<NextResponse> {
  const { pathname, search } = request.nextUrl;

  if (pathname === "/dev" || pathname.startsWith("/dev/")) {
    if (devPagesAllowed(process.env)) return NextResponse.next();
    return new NextResponse("Not found", { status: 404, headers: { "Content-Type": "text/plain; charset=utf-8", ...NO_STORE } });
  }

  // Firefox and other laptop browsers see "Use Chrome or Edge" in place of the
  // page, at the same address, signed in or not (Jed, Dec 2). Phones never do.
  if (needsSupportedBrowser(pathname) && visitorFromHeaders(request.headers).verdict === "blocked") {
    const response = inPlace(request, USE_CHROME_PATH);
    response.headers.set("Vary", "User-Agent, Cookie");
    return response;
  }

  // The phone's continue page, opened on a laptop (a link asked for on the
  // phone, opened from the email on the laptop): they're already there, so on
  // to where they were going.
  if (pathname === CONTINUE_ON_LAPTOP_PATH && visitorFromHeaders(request.headers).device === "laptop") {
    return redirect(request, safeNext(request.nextUrl.searchParams.get("next")));
  }

  // /admin/codes: a real 404 for everyone but the admins in ADMIN_EMAILS, signed in or not (Jed, Dec 7).
  // Gated here, not in the page: under Cache Components a page can't make a 404 status after its shell is sent.
  if (pathname === ADMIN_CODES_PATH) {
    const user = await sessionOf(request);
    if (user !== "unknown" && isCodesAdmin(user)) return NextResponse.next({ headers: NO_STORE });
    return inPlace(request, "/not-found-admin-codes");
  }

  if (needsSignIn(pathname)) {
    // An onboarding screen's own save (a server action posting to its page)
    // answers for itself: signed out or already done, it says where to go. A
    // redirect here would leave the page unable to read the answer.
    if (isWelcomePath(pathname) && request.method === "POST" && request.headers.has("next-action")) return NextResponse.next();
    const user = await sessionOf(request);
    // Not "sign in": they may well be signed in, and signing in couldn't work either.
    if (user === "unknown") return inPlace(request, CANT_CHECK_PATH);
    if (!user) return redirect(request, signInHref(isWelcomePath(pathname) ? (request.nextUrl.searchParams.get("next") ?? "") : `${pathname}${search}`));
    // onboarded is false only when the account row says so (session.ts).
    const onboarded = user.onboarded !== false;
    const step = user.welcomeStep ?? "about";
    if (isWelcomePath(pathname)) {
      const next = request.nextUrl.searchParams.get("next") ?? "";
      if (onboarded) return redirect(request, safeNext(next));
      // The screen that's due, whichever one was asked for: no going back to screen 1, no jumping ahead.
      return pathname === welcomePathFor(step) ? NextResponse.next() : redirect(request, welcomeHref(next, step));
    }
    if (!onboarded && pathname !== CONTINUE_ON_LAPTOP_PATH && visitorFromHeaders(request.headers).device === "laptop") {
      return redirect(request, welcomeHref(`${pathname}${search}`, step));
    }
    return NextResponse.next();
  }

  if (pathname === SIGN_IN_PATH) {
    const user = await sessionOf(request);
    if (user && user !== "unknown") return redirect(request, safeNext(request.nextUrl.searchParams.get("next")));
  }

  return NextResponse.next();
}

export const config = {
  // Literal, as Next requires. Keep the signed-in paths equal to SIGNED_IN_PATHS (lib/nav.ts); test/nav.test.ts checks.
  matcher: [
    "/dev",
    "/dev/:path*",
    "/home",
    "/home/:path*",
    "/teams",
    "/teams/:path*",
    "/games",
    "/games/:path*",
    "/my-board",
    "/my-board/:path*",
    "/sign-in",
    "/continue-on-laptop",
    "/welcome",
    "/welcome/how-heard",
    "/welcome/practice",
    "/welcome/roster",
    "/join",
    "/join/:path*",
    "/admin/codes",
  ],
};
