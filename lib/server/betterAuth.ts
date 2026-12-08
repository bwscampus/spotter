import { betterAuth } from "better-auth";
import { nextCookies } from "better-auth/next-js";
import { magicLink } from "better-auth/plugins";
import { SESSION_DAYS } from "@/lib/legal/keep";
import { record } from "./repo/events";
import { SIGN_IN_LINK_MINUTES } from "@/lib/email/signInEmail";
import { getPool } from "./db";
import { sendSignInLink } from "./email";
import { laptopHandoff } from "./laptopHandoff";
import { redeemSavedCode } from "./redeemOnSignIn";

// =============================================================================
// Sign-in (Dec 1): Better Auth, with Google and a one-time link by email.
// Accounts are the existing users table; Better Auth's own rows are the auth_*
// tables (db/migrations/0039_better_auth.sql). Server only: BETTER_AUTH_SECRET,
// GOOGLE_CLIENT_SECRET and the database never reach the browser (rule 6).
// =============================================================================

const DAY_S = 24 * 60 * 60;

/** How long a session lasts, and how often using it pushes that out (Jed, Dec 1: 7 days). */
export { SESSION_DAYS };

/** Sign-in links one network may ask for, and open, per hour (5, as before the rebuild). */
export const LINKS_PER_HOUR = 5;

function createAuth() {
  return betterAuth({
    appName: "StatCast",
    baseURL: process.env.APP_URL || "http://localhost:3000",
    secret: process.env.BETTER_AUTH_SECRET,
    database: getPool(),
    user: {
      modelName: "users",
      fields: { emailVerified: "email_verified", createdAt: "created_at", updatedAt: "updated_at" },
    },
    session: {
      modelName: "auth_sessions",
      fields: {
        userId: "user_id",
        expiresAt: "expires_at",
        ipAddress: "ip_address",
        userAgent: "user_agent",
        createdAt: "created_at",
        updatedAt: "updated_at",
      },
      expiresIn: SESSION_DAYS * DAY_S,
      updateAge: DAY_S,
    },
    account: {
      modelName: "auth_accounts",
      fields: {
        accountId: "account_id",
        providerId: "provider_id",
        userId: "user_id",
        accessToken: "access_token",
        refreshToken: "refresh_token",
        idToken: "id_token",
        accessTokenExpiresAt: "access_token_expires_at",
        refreshTokenExpiresAt: "refresh_token_expires_at",
        createdAt: "created_at",
        updatedAt: "updated_at",
      },
      // Google's tokens are never used, but Better Auth keeps them: encrypted with the secret.
      encryptOAuthTokens: true,
      // On by default, and Google is NOT a trusted provider: an existing account
      // with the same email joins a Google sign-in only when Google says it
      // verified that email (TECH_RULES, sign-in).
      accountLinking: { enabled: true },
    },
    verification: {
      modelName: "auth_verifications",
      fields: { expiresAt: "expires_at", createdAt: "created_at", updatedAt: "updated_at" },
    },
    rateLimit: {
      storage: "database",
      modelName: "auth_rate_limits",
      fields: { lastRequest: "last_request" },
    },
    advanced: {
      database: { generateId: "uuid" },
      // Railway's edge overwrites X-Real-IP on every request: the one client-IP header nobody can forge (lib/server/request.ts).
      ipAddress: { ipAddressHeaders: ["x-real-ip"] },
    },
    // signup_completed (SPEC, Usage Analytics): once per account, by how it signed up. Never throws.
    databaseHooks: {
      user: {
        create: {
          after: async (user, context) => {
            await record(user.id, "signup_completed", { method: context?.path?.includes("magic-link") ? "email" : "google" });
          },
        },
      },
      // A card code saved on /join is used by the first session that starts (lib/server/redeemOnSignIn.ts).
      session: {
        create: {
          after: async (session, context) => {
            await redeemSavedCode(session.userId, context);
          },
        },
      },
    },
    socialProviders: {
      google: {
        clientId: process.env.GOOGLE_CLIENT_ID ?? "",
        clientSecret: process.env.GOOGLE_CLIENT_SECRET ?? "",
        // A shared press-box laptop: always ask which Google account.
        prompt: "select_account",
      },
    },
    plugins: [
      magicLink({
        expiresIn: SIGN_IN_LINK_MINUTES * 60,
        // Only the token's SHA-256 is stored (TECH_RULES: emailed links stored as SHA-256 only).
        storeToken: "hashed",
        rateLimit: { window: 60 * 60, max: LINKS_PER_HOUR },
        sendMagicLink: async ({ email, url }) => sendSignInLink(email, url),
      }),
      // Phone to laptop: the "Continue on your laptop" email and its link (Jed, Dec 2).
      laptopHandoff(),
      // Last, as Better Auth asks: lets server actions set the session cookie.
      nextCookies(),
    ],
  });
}

let instance: ReturnType<typeof createAuth> | null = null;

/** Better Auth, made on first use so a build without a database can still import this file. */
export function getAuth(): ReturnType<typeof createAuth> {
  instance ??= createAuth();
  return instance;
}
