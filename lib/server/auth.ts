import { headers } from "next/headers";
import { cache } from "react";
import type { Approval } from "@/lib/auth/approval";
import { SIGNED_OUT_NOTE, SWITCHED_OFF_NOTE } from "@/lib/usage/limits";
import { getAuth } from "./betterAuth";
import { queryOne } from "./db";
import { NO_STORE } from "./request";
import type { SessionUser } from "./session";
import { APP_NAME } from "@/lib/brand";
import type { WelcomeStep } from "@/lib/nav";

// Who is asking, and what they may do. Identity always comes from the session
// cookie, never from the request body (Production Standard API-1).

export type GateCode = "signed_out" | "not_approved" | "approval_unavailable" | "email_not_verified";

/** Said beside the 403 when an account hasn't confirmed its email. Every Google or emailed-link sign-in confirms it, so only accounts from the old build can see this. */
export const VERIFY_NOTE = `Confirm your email first: sign in to ${APP_NAME} with Google or an email link.`;
export type Refusal = { ok: false; response: Response };
export type Allowed = { ok: true; user: SessionUser };

function refuse(status: number, code: GateCode | "not_found", error: string): Refusal {
  return { ok: false, response: Response.json({ code, error }, { status, headers: NO_STORE }) };
}

/**
 * The onboarding screen an account still has to see, in SQL over `users`: null
 * once it's past them all. The practice step (0056) only comes before a first
 * roster: an account with a team, or a booth partner, never sees it.
 */
export const WELCOME_STEP_SQL = `case when onboarded_at is null then 'about' when how_heard_at is null then 'how-heard' when first_roster_at is null and practice_at is null then 'practice' when first_roster_at is null then 'roster' end`;

type AccountRow = { approved: boolean; is_admin: boolean; welcome_step: WelcomeStep | null };

/** The signed-in user from Better Auth's session (0039), or null with no valid session. Throws when the database can't be reached. */
export async function readSession(requestHeaders: Headers): Promise<SessionUser | null> {
  const session = await getAuth().api.getSession({ headers: requestHeaders });
  if (!session) return null;
  // What Better Auth doesn't know about: the off switch, admin, onboarding.
  const account = await queryOne<AccountRow>(
    `select approved, is_admin,
            ${WELCOME_STEP_SQL} as welcome_step
       from users where id = $1`,
    [session.user.id],
  );
  if (!account) return null;
  return {
    id: session.user.id,
    email: session.user.email,
    name: session.user.name || null,
    approved: account.approved,
    isAdmin: account.is_admin,
    emailVerified: session.user.emailVerified === true,
    signedInAt: new Date(session.session.createdAt),
    onboarded: account.welcome_step === null,
    ...(account.welcome_step ? { welcomeStep: account.welcome_step } : {}),
  };
}

/** The session, or "unknown" when the database could not be asked. */
async function sessionOrUnknown(): Promise<SessionUser | null | "unknown"> {
  // Outside the try: during a build this is how Next learns the page depends on
  // the request and must not be prerendered, and that signal must not be caught.
  const requestHeaders = await headers();
  try {
    return await readSession(requestHeaders);
  } catch {
    return "unknown";
  }
}

/** Where the account stands, for pages. Read once per request. */
export const getViewer = cache(async (): Promise<Approval & { user?: SessionUser }> => {
  const session = await sessionOrUnknown();
  if (session === "unknown") return { status: "unknown" };
  if (!session) return { status: "signed_out" };
  return { status: session.approved ? "approved" : "waiting", userId: session.id, user: session };
});

/** Any signed-in account, approved or not. */
export async function requireUser(): Promise<Allowed | Refusal> {
  const session = await sessionOrUnknown();
  if (session === "unknown") {
    return refuse(503, "approval_unavailable", "Could not check your account just now. Try again in a moment.");
  }
  if (!session) return refuse(401, "signed_out", SIGNED_OUT_NOTE);
  return { ok: true, user: session };
}

/**
 * The gate in front of everything that spends money. Every route that calls
 * OpenRouter or Deepgram runs this first and returns its response when it says
 * no (docs/V3_DEFINITION.md section 5). It fails closed: a database outage is
 * 503 approval_unavailable, which DeepgramStream retries with backoff.
 */
export async function requireApprovedUser(): Promise<Allowed | Refusal> {
  const gate = await requireUser();
  if (!gate.ok) return gate;
  // approved is only an off switch now (no approval step): false means switched off.
  if (!gate.user.approved) return refuse(403, "not_approved", SWITCHED_OFF_NOTE);
  return gate;
}

/**
 * The full gate for anything that spends money (Production Standard AUTH-2):
 * signed in, not switched off, and holding a confirmed email address. A Google
 * or emailed-link sign-in confirms it; an old-build password account that never
 * did gets 403 email_not_verified until it signs in one of those ways, and can
 * use everything that costs nothing. Fails closed like requireApprovedUser.
 */
export async function requireVerifiedUser(): Promise<Allowed | Refusal> {
  const gate = await requireApprovedUser();
  if (!gate.ok) return gate;
  if (gate.user.emailVerified !== true) return refuse(403, "email_not_verified", VERIFY_NOTE);
  return gate;
}

/** Admin pages and routes. A non-admin gets 404, so the page does not admit it exists. */
export async function requireAdmin(): Promise<Allowed | Refusal> {
  const gate = await requireUser();
  if (!gate.ok) return gate;
  if (!gate.user.isAdmin) return refuse(404, "not_found", "Not found.");
  return gate;
}
