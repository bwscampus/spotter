import type { Metadata } from "next";
import { ButtonLink } from "@/components/ds/Button";
import { BrowserRow } from "@/components/setup/BrowserRow";
import { SetupFrame, StepKicker } from "@/components/setup/SetupFrame";
import { pageUser } from "@/lib/server/pageUser";
import { getAbout, getBoardChoices } from "@/lib/server/repo/account";
import { nameToUse, SEAT_LABELS, SETUP_SPORT_LABELS, SETUP_SPORTS, TEMPLATE_CHOICES, templateSports } from "@/lib/setup/choices";

export const metadata: Metadata = { title: "Setup done" };

const ROW = "grid grid-cols-[130px_1fr_auto] items-center gap-3 border-b border-sb-rule px-3.5 py-3";
const KEY = "font-sb-mono text-xs font-semibold";
const SET = "font-sb-mono text-xs font-semibold text-sb-ok";
const LATER = "font-sb-mono text-xs font-semibold text-sb-warn";

/**
 * Setup's last screen (design: O-Done): what was chosen, and where to go
 * next. No game is made here (docs/SPEC.md section 3): Home's checklist leads
 * to the first team and the first game.
 */
export default async function SetupDone() {
  const user = await pageUser({ onboarding: "skip" });
  const [about, choices] = await Promise.all([getAbout(user.id), getBoardChoices(user.id)]);
  const name = nameToUse(choices.displayName, choices.accountName);
  const sports = SETUP_SPORTS.filter((sport) => about.sports.includes(sport)).map((sport) => SETUP_SPORT_LABELS[sport]);
  const seats = about.roles.map((role) => SEAT_LABELS[role]);
  // The board rows: one per sport that has templates and was picked.
  const boards = templateSports(about.sports).map((sport) => {
    const code = (sport === "football" ? choices.footballTemplate : choices.basketballTemplate) ?? TEMPLATE_CHOICES[sport][0].code;
    return `${code} · ${TEMPLATE_CHOICES[sport].find((choice) => choice.code === code)?.name ?? ""}`;
  });

  return (
    <SetupFrame step="done">
      <main id="main" className="box-border flex flex-1 flex-wrap items-start gap-14 px-[clamp(16px,4.4vw,64px)] py-14">
        <div className="min-w-0 flex-[1.2_1_min(420px,100%)]">
          <StepKicker>SETUP DONE</StepKicker>
          <h1 className="mt-2 mb-0 font-sb-cond text-[56px] leading-none font-bold">{name ? `You're set, ${name}.` : "You're set."}</h1>
          <p className="mt-3.5 mb-0 max-w-[560px] text-lg leading-[1.55] text-sb-ink-2">
            Next, add the two teams for your next game. Upload whatever the schools sent you; it takes a few minutes per team.
          </p>
          <div className="mt-7 flex flex-wrap items-center gap-x-5 gap-y-3.5">
            <ButtonLink variant="primary" href="/teams/new" className="min-h-14 px-[22px] text-lg">
              Add your first team
            </ButtonLink>
            <ButtonLink variant="outline" href="/home" className="min-h-12 border-2 px-[18px] text-base">
              Go to Home
            </ButtonLink>
          </div>
        </div>
        <div className="min-w-0 flex-[1_1_min(360px,100%)] border-2 border-sb-ink bg-white">
          <h2 className="m-0 bg-sb-ink px-3.5 py-[9px] font-sb-cond text-[15px] font-bold tracking-[.08em] text-sb-paper">YOUR SETUP</h2>
          <dl className="m-0 text-base">
            <div className={ROW}>
              <dt className={KEY}>SPORTS</dt>
              <dd className="m-0">{sports.join(", ") || "Not set"}</dd>
              <span className={sports.length > 0 ? SET : LATER}>{sports.length > 0 ? "SET" : "LATER"}</span>
            </div>
            <div className={ROW}>
              <dt className={KEY}>YOUR SEAT</dt>
              <dd className="m-0">{seats.join(", ") || "Not set"}</dd>
              <span className={seats.length > 0 ? SET : LATER}>{seats.length > 0 ? "SET" : "LATER"}</span>
            </div>
            <div className={ROW}>
              <dt className={KEY}>BROWSER</dt>
              <BrowserRow />
            </div>
            <div className={ROW}>
              <dt className={KEY}>BOARD</dt>
              <dd className="m-0">{boards.join(", ") || (sports.length > 0 ? "Number lookup" : "F1 · Position boxes")}</dd>
              <span className={SET}>SET</span>
            </div>
          </dl>
          <p className="m-0 px-3.5 py-3 text-sm text-sb-ink-3">Change any of this in Settings.</p>
        </div>
      </main>
    </SetupFrame>
  );
}
