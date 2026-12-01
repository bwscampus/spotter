import Link from "next/link";
import type { ReactNode } from "react";
import { SitePage } from "@/components/layout/Page";
import type { SiteNavKey } from "@/components/layout/SiteHeader";
import { Kicker } from "@/components/site/parts";
import { CONTACT_EMAIL } from "@/lib/ui/site";

// =============================================================================
// The one card every sign-in screen is drawn in (design: W-Auth): sign in,
// create account, forgot password, check your email, new password, and the
// page a confirmation link lands on. Beside it sits a short list of facts.
//
// The card is only the frame. Each screen's own form is its child.
// =============================================================================

const LINK = "font-semibold text-sb-ink underline hover:text-sb-stamp";

/** The red box at the top of a card when something went wrong. It is announced as soon as it appears. */
export function AuthAlert({ head, children, link }: { head: string; children: ReactNode; link?: { href: string; label: string } }) {
  return (
    <div role="alert" className="mt-[18px] border-2 border-l-8 border-sb-stamp bg-sb-stamp-fill px-3.5 py-3 text-[15px] leading-normal">
      <b className="block font-bold text-sb-stamp-dark">{head}</b>
      {children}
      {link && (
        <>
          {" "}
          <Link href={link.href} className={LINK}>
            {link.label}
          </Link>
        </>
      )}
    </div>
  );
}

export function AuthCard({
  band,
  title,
  sub,
  children,
  foot,
  legal = false,
}: {
  /** The black strip's words: "SIGN IN". */
  band: string;
  title: string;
  sub: ReactNode;
  children: ReactNode;
  /** The line under the form that leads to another screen: "New here? Create an account". */
  foot: { text: string; href: string; label: string };
  /** Show "By continuing you agree to…" under the card. */
  legal?: boolean;
}) {
  return (
    <section className="w-full max-w-[460px] min-w-0 flex-[0_1_460px]">
      <div className="border-2 border-sb-ink bg-white shadow-sb-hard">
        <div className="bg-sb-ink px-4 py-2.5 font-sb-cond text-[15px] leading-none font-bold tracking-[.08em] text-sb-paper">{band}</div>
        <div className="p-[clamp(20px,4vw,32px)]">
          <h1 className="m-0 font-sb-cond text-[clamp(30px,3vw,38px)] leading-[1.05] font-bold">{title}</h1>
          <p className="mt-2 mb-0 text-base leading-normal text-sb-ink-2">{sub}</p>
          {children}
          <p className="mt-[22px] mb-0 border-t border-sb-ink pt-3.5 text-[15px]">
            {foot.text}{" "}
            <Link href={foot.href} className={LINK}>
              {foot.label}
            </Link>
          </p>
        </div>
      </div>
      {legal && (
        <p className="mx-0.5 mt-4 mb-0 font-sb-mono text-[13px] leading-normal text-sb-ink-3">
          By continuing you agree to the{" "}
          <Link href="/terms" className="text-sb-ink underline hover:text-sb-stamp">
            Terms
          </Link>{" "}
          and{" "}
          <Link href="/privacy" className="text-sb-ink underline hover:text-sb-stamp">
            Privacy policy
          </Link>
          .
        </p>
      )}
    </section>
  );
}

type Fact = [mark: string, head: string, detail: string];

// Each of these is a promise the code keeps (docs/BUILD_PROGRESS.md, phase 3: "The three promises").
const KEEP: readonly Fact[] = [
  ["A", "Audio is never stored", "Only streamed for recognition while listening."],
  ["F", "Files are read, then deleted", "We keep the rosters you approve, not the files."],
  ["G", "Game logs are opt-in", "First names and schools taken out, and only if you turn it on."],
  ["?", "Questions", CONTACT_EMAIL],
];

const GET: readonly Fact[] = [
  ["1", "Upload rosters in any format", "PDF, photo, spreadsheet or pasted text."],
  ["2", "Add pronunciations once", "Saved for every game against that team."],
  ["3", "Your board, built for you", "Storylines from your own uploads."],
  ["4", "Call the game", "Say a name, his box opens."],
];

/** The list beside the card: what you get (on Create account), or what we keep and don't (everywhere else). */
export function AuthAside({ kind }: { kind: "get" | "keep" }) {
  const facts = kind === "get" ? GET : KEEP;
  return (
    <aside className="w-full max-w-[460px] min-w-0 flex-[0_1_380px]">
      <Kicker>{kind === "get" ? "WHAT YOU GET" : "WHAT WE KEEP, AND WHAT WE DON’T"}</Kicker>
      <ul className="mt-3 mb-0 list-none border-t-[3px] border-sb-ink p-0">
        {facts.map(([mark, head, detail]) => (
          <li key={head} className="grid grid-cols-[40px_1fr] gap-2.5 border-b border-sb-ink py-3.5">
            <span aria-hidden="true" className="font-sb-cond text-[22px] leading-none font-bold text-sb-stamp">
              {mark}
            </span>
            <span>
              <b className="block font-sb-cond text-lg leading-[1.2] font-bold">{head}</b>
              <span className="mt-[3px] block text-[15px] leading-normal break-words text-sb-ink-2">{detail}</span>
            </span>
          </li>
        ))}
      </ul>
    </aside>
  );
}

/** A whole sign-in screen: the site's header and footer, the card, and the list beside it. */
export function AuthScreen({
  active = null,
  aside = "keep",
  note,
  children,
}: {
  active?: SiteNavKey | null;
  aside?: "get" | "keep";
  /** A line above the card, such as the one for someone arriving from a booth invite. */
  note?: ReactNode;
  children: ReactNode;
}) {
  return (
    <SitePage active={active}>
      {note}
      <div className="flex flex-wrap items-start justify-center gap-x-[clamp(32px,6vw,96px)] gap-y-8 px-[clamp(16px,4vw,48px)] py-[clamp(28px,6vw,80px)]">
        {children}
        <AuthAside kind={aside} />
      </div>
    </SitePage>
  );
}
