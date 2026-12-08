import type { Metadata } from "next";
import { Caveat } from "next/font/google";
import Link from "next/link";
import { ButtonLink } from "@/components/ds/Button";
import { Hero } from "@/components/landing/Hero";
import { DeletedNote } from "@/components/landing/DeletedNote";
import { LandingEvents } from "@/components/landing/LandingEvents";
import { CallLoop, DemoBoard, NamesLoop, OpenTile, StoryColumn, UploadLoop } from "@/components/landing/Loops";
import { Reveal } from "@/components/landing/Reveal";
import { CopyLink, DemoButton, SmoothScroll } from "@/components/landing/Scrolling";
import { TemplateCollage } from "@/components/landing/TemplateCollage";
import { APP_NAME } from "@/lib/brand";
import { cn } from "@/lib/utils";
import "@/components/landing/landing.css";

// =============================================================================
// The landing page (SPEC, Landing Screen; Jed's demo, Dec 3). The press box
// opens it; under it, the demo, Paper vs StatCast, How it works, Upload your
// own template, Never butcher a name, Storylines, and the closing call to
// action. Every board on it is the real live board with the made-up practice
// teams (components/landing/PracticeBoard.tsx).
// =============================================================================

export const metadata: Metadata = {
  title: `${APP_NAME}: Say the name. See the stats.`,
  description: `${APP_NAME} gives sports announcers voice-activated stats and storylines in a personalized spotting board.`,
};

/** The handwriting on the paper boards in the collage; self-hosted (the CSP allows fonts from this site only). */
const hand = Caveat({ subsets: ["latin"], weight: "500", variable: "--font-hand" });

const PRIVACY_LINE = "Your files are read to build your board, then deleted. Audio is processed live and never stored.";

const COMPARE = [
  {
    task: "Preparation",
    paper: "Painstaking hours of cramming notes onto a small board",
    ours: `Upload information and ${APP_NAME} quickly organizes it into a virtual board`,
  },
  {
    task: "In-Game Stats",
    paper: "A rushed search for information",
    ours: "The player’s tile is automatically highlighted so you can easily find it",
  },
  { task: "Changes", paper: "Scribbling over information becomes unreadable", ours: "Easily edit a player on your screen" },
];

/** The buttons under the hero's words and the closing line: a demo, and sign-in (on a phone, send it to the laptop). */
function Actions({ up = false }: { up?: boolean }) {
  return (
    <div className="flex flex-wrap items-center justify-center gap-3">
      <DemoButton up={up} />
      <ButtonLink href="/sign-in" variant="glass" className="max-[760px]:hidden" data-track="signup_started">
        Sign in / Create an account
      </ButtonLink>
      <ButtonLink href="/sign-in" variant="glass" className="min-[761px]:hidden" data-track="send_to_laptop_clicked">
        Send to my laptop
      </ButtonLink>
      <CopyLink className="min-[761px]:hidden" />
    </div>
  );
}

const sectionTitle = "text-display font-light text-balance";
const body = "text-lead text-slate";

export default function Landing() {
  return (
    <div className={cn(hand.variable, "flex flex-1 flex-col")}>
      <SmoothScroll />
      <LandingEvents />
      <DeletedNote />
      <Hero>
        <h1 id="hero-title" className={cn("lp-rise", "text-display font-light text-ink md:text-hero")} data-rise>
          <span className="whitespace-nowrap">Say the name.</span> <span className="whitespace-nowrap">See the stats.</span>
        </h1>
        <p className={cn("lp-rise", "mx-auto mt-3 mb-5 max-w-[40ch] text-lead font-light text-slate")} data-rise>
          {APP_NAME} provides you with voice-activated stats and storylines in your personalized spotting board.
        </p>
        <div className="lp-rise" data-rise>
          <Actions />
        </div>
      </Hero>

      <main className="flex flex-col gap-section pt-section pb-block">
        <Reveal id="demo" className="scroll-mt-6" labelledBy="demo-title">
          <h2 id="demo-title" className="sr-only">
            Demo
          </h2>
          <DemoBoard />
          <p className="mt-5 text-center">
            <Link href="/privacy" className="text-body text-slate underline decoration-rule underline-offset-4 hover:text-ink">
              {PRIVACY_LINE}
            </Link>
          </p>
        </Reveal>

        <Reveal labelledBy="compare-title">
          <h2 id="compare-title" className={cn(sectionTitle, "text-center")}>
            Paper vs {APP_NAME}
          </h2>
          <div
            role="table"
            aria-label={`The Old Way (Paper) compared to ${APP_NAME}`}
            className="mt-block overflow-hidden rounded-tile border border-ink bg-surface"
          >
            <div role="row" className="grid grid-cols-2 bg-ink md:grid-cols-[12rem_1fr_1.15fr]">
              <span role="columnheader" className="max-md:hidden">
                <span className="sr-only">Task</span>
              </span>
              <span role="columnheader" className="px-4 py-3 text-body font-medium text-page md:px-6">
                The Old Way (Paper)
              </span>
              <span role="columnheader" className="bg-azure px-4 py-3 text-title font-medium text-on-azure md:px-6">
                {APP_NAME}
              </span>
            </div>
            {COMPARE.map((row) => (
              <div key={row.task} role="row" className="grid grid-cols-2 border-t border-rule md:grid-cols-[12rem_1fr_1.15fr]">
                <span
                  role="rowheader"
                  className="bg-page px-4 py-3 text-body font-medium max-md:col-span-2 max-md:border-b max-md:border-rule md:border-r md:px-6 md:py-6"
                >
                  {row.task}
                </span>
                <span role="cell" className="flex gap-3 border-r border-rule px-4 py-4 text-body text-slate md:px-6 md:py-6">
                  <i className="lp-ic-x" aria-hidden />
                  {row.paper}
                </span>
                <span
                  role="cell"
                  className="flex gap-3 bg-azure-50 px-4 py-4 text-body font-medium text-ink shadow-[inset_3px_0_0_var(--sc-signal)] md:px-6 md:py-6"
                >
                  <i className="lp-ic-ok" aria-hidden />
                  {row.ours}
                </span>
              </div>
            ))}
          </div>
        </Reveal>

        <Reveal labelledBy="how-title">
          <h2 id="how-title" className={sectionTitle}>
            How it works
          </h2>
          <ol className="mt-block grid gap-block md:grid-cols-3 md:gap-8">
            {[
              {
                n: 1,
                title: "Upload rosters and stats",
                text: "Any format: MaxPreps printouts, school PDFs, a coach's spreadsheet, a phone photo.",
                art: <UploadLoop />,
              },
              { n: 2, title: "Check the names", text: "Blanks get flagged. Ask the coach, type it once, done for the season.", art: <NamesLoop /> },
              { n: 3, title: "Call the game", text: "Talk like you always do. Say a name and the tile opens on the spot.", art: <CallLoop /> },
            ].map((step) => (
              <li key={step.n}>
                {step.art}
                <h3 className="mt-5 flex items-center gap-3 text-title font-medium">
                  <span className="grid size-8 shrink-0 place-items-center rounded-pill bg-ink text-body text-page">{step.n}</span>
                  {step.title}
                </h3>
                <p className={cn(body, "mt-1")}>{step.text}</p>
              </li>
            ))}
          </ol>
        </Reveal>

        <Reveal labelledBy="template-title" className="grid items-center gap-block md:grid-cols-[minmax(16rem,0.8fr)_1.4fr] md:gap-14">
          <div>
            <h2 id="template-title" className={sectionTitle}>
              Upload your own template
            </h2>
            <p className={cn(body, "mt-4")}>
              Upload files of your previous prep boards, and {APP_NAME} will use that model to build its digital versions. If you don’t want to use your own
              template, choose from one of our preset options.
            </p>
          </div>
          <TemplateCollage />
        </Reveal>

        <Reveal labelledBy="names-title" className="grid items-center gap-block md:grid-cols-2 md:gap-16">
          <div>
            <h2 id="names-title" className={sectionTitle}>
              Never butcher a name again
            </h2>
            <p className={cn(body, "mt-4")}>
              Type how to say a hard name once and it stays with the player all season. Say the name on air and the tile opens with the pronunciation right
              under it.
            </p>
          </div>
          <div className="frosted rounded-glass p-3">
            <OpenTile />
          </div>
        </Reveal>

        <Reveal labelledBy="story-title" className="grid items-center gap-block md:grid-cols-2 md:gap-16">
          <div className="md:order-2">
            <h2 id="story-title" className={sectionTitle}>
              Storylines, not just stats
            </h2>
            <p className={cn(body, "mt-4")}>
              Record chases, streaks, rematches and common opponents sit beside your board with each team’s coach and schedule, ready when the moment comes.
            </p>
          </div>
          <div className="frosted mx-auto w-fit rounded-glass p-3">
            <StoryColumn />
          </div>
        </Reveal>

        <Reveal labelledBy="closing-title" className="py-section text-center">
          <h2 id="closing-title" className="mx-auto max-w-[16ch] text-display font-light text-balance md:text-hero">
            Your next game already has a prep board.
          </h2>
          <p className="mt-3 mb-7 text-title font-light text-slate">Upload information now.</p>
          <Actions up />
          <p className="mt-7 text-body text-slate">Free while we launch. It will be free forever to the first 12 users.</p>
        </Reveal>
      </main>
    </div>
  );
}
