import { APP_NAME } from "@/lib/brand";
import { oneButtonEmail } from "./layout";

// The "Continue on your laptop" email (Jed, Dec 2; SPEC, phone handoff): sent
// after a sign-in on a phone. Its one button signs them in on the laptop and
// opens where they left off.

export const CONTINUE_LINK_HOURS = 24;

export function continueEmail(url: string): { subject: string; text: string; html: string } {
  return oneButtonEmail({
    subject: "Continue on your laptop",
    intro: `You signed in to ${APP_NAME} on your phone. Open this on your laptop to pick up where you left off.`,
    button: `Open ${APP_NAME}`,
    url,
    closing: `The button signs you in. It works once, for the next ${CONTINUE_LINK_HOURS} hours. ${APP_NAME} works best in Chrome or Edge on a laptop.`,
  });
}
