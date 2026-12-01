import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { ButtonLink } from "@/components/ds/Button";
import { PracticeGame } from "@/components/game/PracticeGame";
import { SetupFrame, stepHref } from "@/components/setup/SetupFrame";
import { practiceSport } from "@/lib/practice/practiceGame";
import { pageUser } from "@/lib/server/pageUser";
import { getAbout, getBoardChoices } from "@/lib/server/repo/account";
import { templateForSport } from "@/lib/setup/choices";

export const metadata: Metadata = { title: "Try it" };

/**
 * Setup step 3 (design: O-Try): the practice board, in the sport and template
 * this account chose, with made-up teams. Read three names out loud and watch
 * their boxes open. Nothing here is saved, counted or logged. Signed-in
 * accounts only, because the mic needs a speech token.
 */
export default async function SetupTry() {
  await connection();
  const user = await pageUser({ onboarding: "skip" });
  const [about, choices] = await Promise.all([
    getAbout(user.id),
    getBoardChoices(user.id),
  ]);
  // Football if they call it; basketball if that is what they call instead.
  const sport = practiceSport(
    about.sports.includes("football")
      ? "football"
      : about.sports.includes("basketball")
        ? "basketball"
        : "football",
  );
  const done = stepHref("done");

  return (
    <SetupFrame step="try" fill>
      <main id="main" className="flex min-h-0 flex-1 flex-col">
        <div className="flex flex-none flex-wrap items-center gap-x-5 gap-y-2 border-b-2 border-sb-ink bg-white px-[clamp(16px,3vw,32px)] py-2.5">
          <div className="min-w-0">
            <div className="font-sb-mono text-xs font-semibold text-sb-stamp">
              STEP 3 OF 3 · TRY IT
            </div>
            <h1 className="m-0 font-sb-cond text-[22px] leading-[1.15] font-bold">
              Press Start listening and read three names out loud.
            </h1>
            <div className="mt-0.5 font-sb-mono text-[13px] font-medium text-sb-ink-2">
              Tip: Full screen (top right of the board) hides your tabs and
              address bar.
            </div>
          </div>
          <span className="ml-auto font-sb-mono text-sm font-medium text-sb-ink-2">
            No mic? Tap the names on the left.
          </span>
          <Link
            href={done}
            className="inline-flex min-h-11 items-center px-1.5 text-base font-medium text-sb-ink underline hover:text-sb-stamp"
          >
            Skip
          </Link>
          <ButtonLink
            variant="primary"
            href={done}
            className="px-[22px] text-base"
          >
            Finish setup
          </ButtonLink>
        </div>
        <div className="min-h-0 flex-1">
          <PracticeGame
            hasApiKey={Boolean(process.env.DEEPGRAM_API_KEY?.trim())}
            nextHref={done}
            nextLabel="Finish setup"
            sport={sport}
            template={templateForSport(choices, sport)}
            homeSide={choices.homeSide}
            fill="box"
          />
        </div>
      </main>
    </SetupFrame>
  );
}
