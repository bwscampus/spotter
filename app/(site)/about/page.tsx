import type { Metadata } from "next";
import Link from "next/link";
import { ButtonLink } from "@/components/ds/Button";
import { APP_NAME } from "@/lib/brand";

export const metadata: Metadata = { title: "About" };

const LINK = "text-azure underline underline-offset-2 hover:text-azure-hover";

/** The same three steps as the home page's How it works. */
const STEPS = [
  { title: "Upload rosters and stats", text: "Any format: MaxPreps printouts, school PDFs, a coach's spreadsheet, a phone photo. StatCast builds the board." },
  { title: "Check the names", text: "Teach it how a name is said once, and it's right for the season." },
  { title: "Call the game", text: "Talk like you always do. Say a name and that player's tile opens with their stats and storylines." },
] as const;

/** About (Claude's call, Dec 6; Jed delegated): what StatCast is, who it's for, how it works, the privacy promises in a line, and Contact. No bio. */
export default function AboutPage() {
  return (
    <main className="mx-auto w-full max-w-[1120px] flex-1 px-gutter pt-block pb-block">
      <h1 className="text-hero font-light text-balance">About {APP_NAME}</h1>
      <p className="mt-3 max-w-[60ch] text-lead">
        {APP_NAME} is a spotting board on a laptop screen for the people who call high school and college games: public address announcers, radio and streaming
        play-by-play, and their booth partners. Your rosters, stats and storylines go in before the game, and a player&apos;s tile opens the moment you say the
        name.
      </p>
      <p className="mt-3 max-w-[60ch] text-slate">
        It replaces hours of cramming notes onto a paper board, and the rushed search for a number in the middle of a play. A tap always works too, and you can
        print the board as a backup.
      </p>

      <section aria-labelledby="about-how" className="mt-block">
        <h2 id="about-how" className="text-title font-light">
          How it works
        </h2>
        <ol className="mt-3 grid gap-x-10 gap-y-6 md:grid-cols-3">
          {STEPS.map((step, index) => (
            <li key={step.title} className="border-t border-rule pt-4">
              <p className="text-slate tabular-nums">Step {index + 1}</p>
              <h3 className="mt-1 text-lead font-medium">{step.title}</h3>
              <p className="mt-1 text-slate">{step.text}</p>
            </li>
          ))}
        </ol>
      </section>

      <section aria-labelledby="about-privacy" className="mt-block max-w-[60ch]">
        <h2 id="about-privacy" className="text-title font-light">
          Your data
        </h2>
        <p className="mt-3">
          Your files are read to build your board, then deleted. Audio is processed live and never stored. Nothing is sold and nothing is used for ads. The{" "}
          <Link href="/privacy" className={LINK}>
            Privacy
          </Link>{" "}
          page has the details.
        </p>
      </section>

      <section aria-labelledby="about-contact" className="mt-block">
        <h2 id="about-contact" className="text-title font-light">
          Questions or ideas
        </h2>
        <p className="mt-3 max-w-[60ch] text-slate">{APP_NAME} is free while we launch, and built with announcers. Tell us what would help in the booth.</p>
        <ButtonLink href="/contact" variant="glass" className="mt-4">
          Contact us
        </ButtonLink>
      </section>
    </main>
  );
}
