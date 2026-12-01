import Link from "next/link";
import { APP_NAME } from "@/lib/brand";
import { CONTACT_EMAIL, CONTACT_MAILTO } from "@/lib/ui/site";
import type { LegalSection } from "./LegalPage";

// =============================================================================
// The terms of service's words. Plain language where the rule is settled, and
// a [PLACEHOLDER] wherever a lawyer or Jed still has to decide. Nothing here
// may promise something the product doesn't do.
// =============================================================================

const LINK = "text-sb-ink underline hover:text-sb-stamp";

export const TERMS_SECTIONS: readonly LegalSection[] = [
  {
    title: "The deal",
    body: [
      `These terms cover the ${APP_NAME} website. By making an account you agree to them. If you don't agree, don't use ${APP_NAME}. ${APP_NAME} is provided by [PLACEHOLDER: legal name].`,
    ],
  },
  {
    title: "Your account",
    body: [
      "Keep your password safe. One account per person. Tell us if you think someone else got in.",
      "You must be 13 or older to have an account. [PLACEHOLDER: terms for users under 18]",
    ],
  },
  {
    title: "Price",
    body: ["Free while we launch. If we start charging, we'll tell you at least [PLACEHOLDER] days ahead. [PLACEHOLDER: pricing terms]"],
  },
  {
    title: "What you upload",
    body: [
      `You keep ownership of everything you upload and write. You give us permission to process it only to run ${APP_NAME} for you. Before your first upload, ${APP_NAME} asks you to confirm you have the right to use the file.`,
    ],
    list: [
      "Only upload rosters, stats and schedules you're allowed to use for your broadcast.",
      "Don't upload anything unrelated to calling a game.",
      "You are responsible for the rosters and stats you save and for how you use them on air.",
    ],
  },
  {
    title: "Storylines and stats",
    body: [
      `${APP_NAME} builds storylines from your uploads. They can be wrong if the source is wrong or the file was misread, and the board can open the wrong player or miss a name. Check anything you plan to say on air. If a fact is wrong, tell us through the contact page.`,
    ],
  },
  {
    title: "Acceptable use",
    body: [`Don't use ${APP_NAME} to harass or single out anyone, including players. Don't try to break, copy or resell the service.`],
    list: [
      "No scraping or automated access.",
      "No uploading files you don't have rights to.",
      "No sharing your account. A booth partner uses their own.",
      "No trying to reach another account's data or to get around the limits.",
    ],
  },
  {
    title: "Availability",
    body: [`We work to keep ${APP_NAME} running during games, but we can't promise it never goes down. Print a sheet as a backup for big games.`],
  },
  {
    title: "Ending",
    body: [
      <>
        You can delete your account any time from{" "}
        <Link href="/settings" className={LINK}>
          Settings
        </Link>
        . The{" "}
        <Link href="/privacy" className={LINK}>
          privacy policy
        </Link>{" "}
        says what that deletes. We may suspend accounts that break these terms, and we&apos;ll tell you why.
      </>,
    ],
  },
  {
    title: "Liability",
    body: [
      `${APP_NAME} is provided as it is. We are not responsible for mistakes made on a broadcast, or for a game the service was down for.`,
      "[PLACEHOLDER: disclaimer of warranties and limitation of liability, to be written by counsel.]",
    ],
  },
  {
    title: "Law and disputes",
    body: [
      "[PLACEHOLDER: governing law and venue.]",
      <>
        Questions:{" "}
        <a href={CONTACT_MAILTO} className={LINK}>
          {CONTACT_EMAIL}
        </a>
        .
      </>,
    ],
  },
];
