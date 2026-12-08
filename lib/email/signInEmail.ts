import { APP_NAME } from "@/lib/brand";
import { oneButtonEmail } from "./layout";

// The sign-in link email (Jed, Dec 1): plain, friendly words and one button.

export const SIGN_IN_LINK_MINUTES = 15;

export function signInEmail(url: string): { subject: string; text: string; html: string } {
  return oneButtonEmail({
    subject: `Your ${APP_NAME} sign-in link`,
    intro: `Here's your link to sign in to ${APP_NAME}.`,
    button: `Sign in to ${APP_NAME}`,
    url,
    closing: `It works once, for the next ${SIGN_IN_LINK_MINUTES} minutes. If you didn't ask for it, you can ignore this email.`,
  });
}
