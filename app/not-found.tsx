import type { Metadata } from "next";
import Link from "next/link";
import { ButtonLink } from "@/components/ds/Button";
import { SitePage } from "@/components/layout/Page";
import { Kicker } from "@/components/site/parts";
import { getViewerId } from "@/lib/auth/viewer";
import { DEMO_HREF, HOW_HREF, SIGN_IN_HREF, signUpHref } from "@/lib/site/links";

export const metadata: Metadata = { title: "Page not found" };

const SIGN_UP = signUpHref("not_found");
const QUIET_LINK = "inline-flex min-h-11 items-center text-base font-medium text-sb-ink underline hover:text-sb-stamp";

const LINKS: ReadonlyArray<[string, string]> = [
  ["Try the live demo", DEMO_HREF],
  ["How it works", HOW_HREF],
  ["Create an account", SIGN_UP],
  ["Report a broken link", "/contact"],
];

/** A link that goes nowhere, or a team or game that is not this account's (design: W-404). */
export default async function NotFound() {
  // Signed out, an address that isn't public goes to sign-in first, so nearly everyone who sees this has an account.
  const signedIn = (await getViewerId()) !== null;
  const links = signedIn ? LINKS.filter(([, href]) => href !== SIGN_UP) : LINKS;
  return (
    <SitePage signedIn={signedIn}>
      <div className="mx-auto box-border flex w-full max-w-[1180px] flex-wrap items-center gap-x-[clamp(32px,6vw,96px)] gap-y-9 px-[clamp(16px,4vw,48px)] py-[clamp(40px,7vw,104px)]">
        <div className="min-w-0 flex-[1_1_min(420px,100%)]">
          <Kicker>ERROR 404</Kicker>
          <h1 className="mt-2 mb-0 font-sb-cond text-[clamp(44px,6vw,80px)] leading-[.98] font-bold">Flag on the play. This page doesn&apos;t exist.</h1>
          <p className="mt-4 mb-0 max-w-[520px] text-lg leading-[1.55] text-sb-ink-2">
            The link may be old, the address may have a typo, or the page may belong to another account. Here&apos;s where people usually mean to go.
          </p>
          <div className="mt-[26px] flex flex-wrap items-center gap-x-[22px] gap-y-3">
            <ButtonLink variant="primary" href={signedIn ? "/home" : "/"} className="min-h-[50px] px-6 text-[17px]">
              Back to home
            </ButtonLink>
            {signedIn ? (
              <Link href="/teams" className={QUIET_LINK}>
                Your teams
              </Link>
            ) : (
              <Link href={SIGN_IN_HREF} className={QUIET_LINK}>
                Sign in to your teams
              </Link>
            )}
          </div>
        </div>
        <nav aria-label="Popular pages" className="w-full min-w-0 flex-[0_1_380px] border-2 border-sb-ink bg-white shadow-sb-hard">
          <div className="bg-sb-ink px-4 py-2.5 font-sb-cond text-[15px] leading-none font-bold tracking-[.08em] text-sb-paper">TRY ONE OF THESE</div>
          <ul className="m-0 list-none p-0">
            {links.map(([label, href]) => (
              <li key={href} className="border-b border-sb-ink last:border-b-0">
                <Link href={href} className="flex min-h-14 items-center justify-between px-4 text-lg font-semibold text-sb-ink no-underline hover:text-sb-stamp">
                  <span>{label}</span>
                  <span aria-hidden="true">→</span>
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      </div>
    </SitePage>
  );
}
