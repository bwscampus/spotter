import type { WelcomeStep } from "@/lib/nav";

// The signed-in person, as the server sees them. Sessions themselves are Better
// Auth's (lib/server/betterAuth.ts, the auth_sessions table): the browser holds
// a token in an HttpOnly cookie signed with BETTER_AUTH_SECRET, and signing out
// deletes the row, so the server can always revoke a session.

export type SessionUser = {
  id: string;
  email: string;
  name: string | null;
  approved: boolean;
  isAdmin: boolean;
  /**
   * Whether the account has proved it holds its email address: Google vouches
   * for it, and opening an emailed sign-in link proves it. Nothing that spends
   * money opens before it (requireVerifiedUser in auth.ts).
   */
  emailVerified: boolean;
  /** When this session was created, which is when the user last signed in. */
  signedInAt: Date;
  /** Whether the account is past every onboarding screen (answered or skipped). Optional, so a user built by hand reads as onboarded. */
  onboarded?: boolean;
  /** The onboarding screen still to see, when not onboarded: screen 1 ("about"), 2 ("how-heard"), the practice step ("practice") or 3 ("roster"). */
  welcomeStep?: WelcomeStep;
};
