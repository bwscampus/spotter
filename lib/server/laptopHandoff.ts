import type { BetterAuthPlugin } from "better-auth";
import { createAuthEndpoint, sessionMiddleware } from "better-auth/api";
import { setSessionCookie } from "better-auth/cookies";
import { generateRandomString } from "better-auth/crypto";
import { createHash } from "node:crypto";
import * as z from "zod";
import { CONTINUE_LINK_HOURS } from "@/lib/email/continueEmail";
import { HOME_PATH, SIGN_IN_PATH, safeNext } from "@/lib/nav";
import { sendContinueLink } from "./email";

// =============================================================================
// Phone to laptop (Jed, Dec 2; SPEC, phone-to-laptop handoff). After a sign-in
// on a phone, the phone's continue page asks for one "Continue on your laptop"
// email. Its link signs the person in on the laptop, in a session of its own,
// and opens where they left off.
//
// Like a sign-in link (TECH_RULES), only the token's SHA-256 is stored, and it
// works once; it lasts CONTINUE_LINK_HOURS. The page to open is stored with it,
// never in the link. One email per phone session, however often the page loads,
// and another whenever Home's "Send to my laptop" asks for one (Jed, Dec 30):
// the first link may be used or a day old by then. At most one a minute.
// =============================================================================

const HANDOFF = "laptop-handoff:";
const SENT = "laptop-handoff-sent:";
const hash = (token: string) => createHash("sha256").update(token).digest("base64url");

const handoffRecord = z.object({ userId: z.string().min(1), next: z.string() }).strict();

export const laptopHandoff = () =>
  ({
    id: "laptop-handoff",
    endpoints: {
      sendLaptopLink: createAuthEndpoint(
        "/laptop-handoff/send",
        { method: "POST", use: [sessionMiddleware], body: z.object({ next: z.string().max(512).optional(), again: z.boolean().optional() }) },
        async (ctx) => {
          const { session, user } = ctx.context.session;
          const adapter = ctx.context.internalAdapter;
          // Once per session: a second load of the page, or two at once, sends nothing more.
          // Asked for again, once a minute: a reload or a second press sends nothing more.
          const minute = Math.floor(Date.now() / 60_000);
          const sent = ctx.body.again ? `${SENT}${session.id}:${minute}` : `${SENT}${session.id}`;
          const expiresAt = ctx.body.again ? new Date((minute + 2) * 60_000) : new Date(session.expiresAt);
          const first = await adapter.reserveVerificationValue({ identifier: sent, value: "1", expiresAt });
          if (!first) return ctx.json({ status: true, sent: false });

          const token = generateRandomString(32, "a-z", "A-Z", "0-9");
          const handoff = `${HANDOFF}${hash(token)}`;
          await adapter.createVerificationValue({
            identifier: handoff,
            value: JSON.stringify({ userId: user.id, next: safeNext(ctx.body.next) }),
            expiresAt: new Date(Date.now() + CONTINUE_LINK_HOURS * 60 * 60 * 1000),
          });
          const url = new URL(`${ctx.context.baseURL}/laptop-handoff/verify`);
          url.searchParams.set("token", token);
          try {
            await sendContinueLink(user.email, url.toString());
          } catch (error) {
            // Not sent: free this session's one email, so the next visit can ask again.
            await adapter.deleteVerificationByIdentifier(sent);
            await adapter.deleteVerificationByIdentifier(handoff);
            throw error;
          }
          return ctx.json({ status: true, sent: true });
        },
      ),

      openLaptopLink: createAuthEndpoint("/laptop-handoff/verify", { method: "GET", query: z.object({ token: z.string().max(128) }) }, async (ctx) => {
        const origin = new URL(ctx.context.baseURL).origin;
        const fail = () => {
          throw ctx.redirect(new URL(`${SIGN_IN_PATH}?failed=handoff`, origin).toString());
        };
        const consumed = await ctx.context.internalAdapter.consumeVerificationValue(`${HANDOFF}${hash(ctx.query.token)}`);
        if (!consumed || new Date(consumed.expiresAt).getTime() < Date.now()) return fail();
        let record: z.infer<typeof handoffRecord>;
        try {
          record = handoffRecord.parse(JSON.parse(consumed.value));
        } catch {
          return fail();
        }
        const user = await ctx.context.internalAdapter.findUserById(record.userId);
        if (!user) return fail();
        // The laptop's own session: signing out on the phone leaves the laptop signed in.
        const session = await ctx.context.internalAdapter.createSession(user.id);
        if (!session) return fail();
        await setSessionCookie(ctx, { session, user });
        throw ctx.redirect(new URL(safeNext(record.next) || HOME_PATH, origin).toString());
      }),
    },
    rateLimit: [{ pathMatcher: (path: string) => path.startsWith("/laptop-handoff/"), window: 60 * 60, max: 10 }],
  }) satisfies BetterAuthPlugin;
