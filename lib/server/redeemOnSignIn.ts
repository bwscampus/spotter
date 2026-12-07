import type { GenericEndpointContext } from "better-auth";
import { CODE_COOKIE } from "@/lib/founding";
import { record } from "./repo/events";
import { codeFromCookieHeader } from "./promoCookie";
import { redeemCode } from "./repo/promo";

/**
 * A card code saved on /join is used when the session starts (Jed, Dec 7: "redeemed when the account is
 * created, so it survives the email-link round trip"): Better Auth makes a session right after it makes an
 * account, in the same request that opens the emailed link or comes back from Google. The cookie goes
 * with the first sign-in that sees it, so a shared press-box laptop can't pass one person's code to the
 * next. Never throws and never blocks sign-in: a code that can't be used just isn't.
 */
export async function redeemSavedCode(userId: string, context: GenericEndpointContext | null): Promise<void> {
  try {
    const header = context?.headers?.get("cookie") ?? context?.request?.headers.get("cookie") ?? null;
    const code = codeFromCookieHeader(header);
    if (!code) return;
    // The cookie goes only once the answer is known, so a database blip leaves it for the next sign-in.
    const result = await redeemCode(userId, code);
    try {
      context?.setCookie(CODE_COOKIE, "", { maxAge: 0, path: "/" });
    } catch {
      // The code is single-use anyway: a leftover cookie can only ever say "already used".
    }
    if (result === "ok") await record(userId, "code_redeemed");
  } catch {
    console.error("card_code_redeem_failed");
  }
}
