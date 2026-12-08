import Link from "next/link";
import { APP_NAME } from "@/lib/brand";
import { LEGAL_LINK, type LegalSection } from "../LegalPage";

// =============================================================================
// The Terms page's words (Claude's call, Dec 6; Jed delegated): the old ten
// sections, shortened, with nothing that promises what the product doesn't do.
// No legal entity or governing law yet: Jed and a lawyer add them
// (SECURITY-GAPS PRIV-1).
// =============================================================================

export function termsSections(): LegalSection[] {
  return [
    {
      id: "deal",
      title: "The deal",
      body: [`These terms cover ${APP_NAME} at thestatcast.com. By making an account you agree to them. If you don't, please don't use ${APP_NAME}.`],
    },
    {
      id: "account",
      title: "Your account",
      body: [
        "One account per person. Keep access to your email safe, since sign-in links go there, and tell us if you think someone else got in.",
        `You must be 13 or older. If you're under 18, you need a parent's, guardian's or school's OK.`,
      ],
    },
    {
      id: "price",
      title: "Price",
      body: [
        `${APP_NAME} is free while we launch. If we ever start charging, we'll tell you by email well before, and nothing you've already set up will be charged without your say.`,
      ],
    },
    {
      id: "uploads",
      title: "What you upload",
      body: [`You keep ownership of what you upload and write. You let us process it only to run ${APP_NAME} for you.`],
      list: [
        "Only upload rosters, stats and schedules you're allowed to use for your broadcast.",
        "You're responsible for the teams you save and for what you say on air.",
      ],
    },
    {
      id: "accuracy",
      title: "Stats and storylines",
      body: [
        `${APP_NAME} reads your files and listens for names, and both can be wrong: a misread file, a wrong tile, a missed name. Check what you plan to say on air, and keep a printed board for big games.`,
      ],
    },
    {
      id: "use",
      title: "Fair use",
      body: [
        `Don't use ${APP_NAME} to harass or single out anyone, players included. Don't scrape it, resell it, share your account, or try to reach another account's data.`,
      ],
    },
    {
      id: "availability",
      title: "Availability",
      body: [
        `We work hard to keep ${APP_NAME} running during games, but we can't promise it never goes down. ${APP_NAME} is provided as it is, and we aren't responsible for what's said on a broadcast.`,
      ],
    },
    {
      id: "ending",
      title: "Ending",
      body: [
        <>
          You can delete your account any time from your profile. The{" "}
          <Link href="/privacy" className={LEGAL_LINK}>
            Privacy page
          </Link>{" "}
          says what that deletes. We may suspend an account that breaks these terms, and we&apos;ll tell you why.
        </>,
      ],
    },
    {
      id: "questions",
      title: "Questions",
      body: [
        <>
          Use the{" "}
          <Link href="/contact" className={LEGAL_LINK}>
            Contact
          </Link>{" "}
          page. When these terms change, the date at the top changes, and we&apos;ll email account holders about anything important.
        </>,
      ],
    },
  ];
}
