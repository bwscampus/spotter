import { betterAuth } from "better-auth";
import { nextCookies } from "better-auth/next-js";
import { magicLink } from "better-auth/plugins";
import { visitorFromHeaders } from "@/lib/device";
import { SIGN_IN_LINK_MINUTES } from "@/lib/email/signInEmail";
import { getPool } from "./db";
import { sendSignInLink } from "./email";
import { laptopHandoff } from "./laptopHandoff";

// =============================================================================
// Sign-in (Dec 1): Better Auth, with Google and a one-time link by email.
// Accounts are the existing users table; Better Auth's own rows are the auth_*
// tables (db/migrations/0039_better_auth.sql). Server only: BETTER_AUTH_SECRET,
// GOOGLE_CLIENT_SECRET and the database never reach the browser (rule 6).
// =============================================================================

const DAY_S = 24 * 60 * 60;

/** How long a session lasts, and how often using it pushes that out (Jed, Dec 1: 7 days). */
export const SESSION_DAYS = 7;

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
      additionalFields: {
        // Made in Safari on a laptop: a mic check must pass before the first game (SPEC, Sign-In Screen; 0040).
        micCheckRequired: { type: "boolean", fieldName: "mic_check_required", required: false, defaultValue: false, input: false },
      },
    },
    databaseHooks: {
      user: {
        create: {
          // The account is made in the browser that finishes signing up: the one that opens the emailed link, or comes back from Google.
          before: async (user, ctx) => {
            const headers = ctx?.headers ?? ctx?.request?.headers;
            if (!headers || visitorFromHeaders(new Headers(headers)).verdict !== "safari") return;
            return { data: { ...user, micCheckRequired: true } };
          },
        },
      },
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
