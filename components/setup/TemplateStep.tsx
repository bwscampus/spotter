"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ds/Button";
import { Tabs } from "@/components/ds/Tabs";
import { api } from "@/lib/apiClient";
import type { TemplateId } from "@/lib/board/types";
import { TEMPLATE_CHOICES, type TemplateSport } from "@/lib/setup/choices";
import { SampleBoard } from "./SampleBoard";
import { StepKicker, stepHref } from "./SetupFrame";

// =============================================================================
// Setup step 2, "Pick your board." (design: O-Template, O-Template-BB): one
// tab per sport that has templates, three templates to choose from, and the
// real board beside them drawn in the one chosen.
// =============================================================================

const SPORT_TABS: Record<TemplateSport, string> = {
  football: "FOOTBALL",
  basketball: "BASKETBALL",
};

export function TemplateStep({
  sports,
  initial,
}: {
  /** The sports picked in step 1 that have templates. Never empty: the page shows something else when there are none. */
  sports: readonly TemplateSport[];
  initial: Record<TemplateSport, TemplateId>;
}) {
  const router = useRouter();
  const [sport, setSport] = useState<TemplateSport>(sports[0]);
  const [chosen, setChosen] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [trouble, setTrouble] = useState<string | null>(null);
  const choices = TEMPLATE_CHOICES[sport];
  const current =
    choices.find((choice) => choice.code === chosen[sport]) ?? choices[0];

  async function use() {
    if (busy) return;
    setBusy(true);
    setTrouble(null);
    // Only the sports that were on offer are saved.
    const saved = await api("PATCH", "/api/me/profile", {
      ...(sports.includes("football")
        ? { football_template: chosen.football }
        : {}),
      ...(sports.includes("basketball")
        ? { basketball_template: chosen.basketball }
        : {}),
    });
    if (!saved.ok) {
      setBusy(false);
      setTrouble(
        saved.status === 0
          ? "That didn't save. Check your connection and try again."
          : "That didn't save. Try again.",
      );
      return;
    }
    router.push(stepHref("try"));
  }

  /** Up and Down move between the templates, as a group of radio buttons should. */
  function onKeyDown(event: React.KeyboardEvent<HTMLDivElement>) {
    const at = choices.findIndex((choice) => choice.code === current.code);
    const to =
      event.key === "ArrowDown" || event.key === "ArrowRight"
        ? (at + 1) % choices.length
        : event.key === "ArrowUp" || event.key === "ArrowLeft"
          ? (at + choices.length - 1) % choices.length
          : -1;
    if (to < 0) return;
    event.preventDefault();
    setChosen({ ...chosen, [sport]: choices[to].code });
    event.currentTarget
      .querySelectorAll<HTMLElement>('[role="radio"]')
      [to]?.focus();
  }

  return (
    <main
      id="main"
      className="box-border flex min-h-0 flex-1 flex-wrap gap-8 overflow-auto px-[clamp(16px,3.4vw,48px)] pt-7 pb-6"
    >
      <div className="flex min-w-0 flex-[0_1_440px] flex-col">
        <StepKicker>STEP 2 OF 3 · TEMPLATE</StepKicker>
        <h1 className="mt-1.5 mb-0 font-sb-cond text-[40px] leading-none font-bold">
          Pick your board.
        </h1>
        <p className="mt-2 mb-0 text-base leading-normal text-sb-ink-2">
          This is your default. You can switch for any game.
        </p>

        <div className="mt-4 border-b-2 border-sb-ink">
          <Tabs
            label="Sport"
            idBase="setup-sport"
            tabs={sports.map((id) => ({ id, label: SPORT_TABS[id] }))}
            value={sport}
            onChange={setSport}
          />
        </div>
        {/* The templates are the sport tab's panel: the ids are the ones the tabs point at (components/ds/Tabs.tsx). */}
        <div
          role="tabpanel"
          id={`setup-sport-panel-${sport}`}
          aria-labelledby={`setup-sport-tab-${sport}`}
        >
          <div
            role="radiogroup"
            aria-label={`${SPORT_TABS[sport]} templates`}
            onKeyDown={onKeyDown}
            className="border-2 border-t-0 border-sb-ink bg-white"
          >
            {choices.map((choice, index) => {
              const on = choice.code === current.code;
              return (
                <button
                  key={choice.code}
                  type="button"
                  role="radio"
                  aria-checked={on}
                  tabIndex={on ? 0 : -1}
                  onClick={() => setChosen({ ...chosen, [sport]: choice.code })}
                  className="grid w-full cursor-pointer grid-cols-[28px_1fr_auto] items-start gap-3 border-0 border-b border-solid border-sb-ink bg-white p-3.5 text-left font-sb-sans text-sb-ink hover:bg-sb-paper-2 aria-checked:bg-sb-highlighter"
                >
                  <span
                    aria-hidden="true"
                    className="mt-0.5 grid h-[22px] w-[22px] place-items-center rounded-full border-2 border-sb-ink"
                  >
                    {on && (
                      <span className="h-2.5 w-2.5 rounded-full bg-sb-ink" />
                    )}
                  </span>
                  <span>
                    <span className="block font-sb-cond text-[19px] font-bold">
                      {choice.code} · {choice.name}
                    </span>
                    <span className="mt-[3px] block text-[15px] leading-[1.45] text-sb-ink-2">
                      {choice.what}
                    </span>
                  </span>
                  {index === 0 && (
                    <span className="border border-sb-ink px-1.5 py-0.5 font-sb-mono text-[11px] font-semibold">
                      DEFAULT
                    </span>
                  )}
                </button>
              );
            })}
            <div className="grid grid-cols-[28px_1fr_auto] items-start gap-3 border-t border-dashed border-sb-ink bg-sb-paper-2 p-3.5 text-sb-ink-3">
              <span
                aria-hidden="true"
                className="mt-0.5 h-[22px] w-[22px] rounded-full border-2 border-dashed border-sb-rule-3"
              />
              <span>
                <span className="block font-sb-cond text-[19px] font-bold">
                  Your own layout
                </span>
                <span className="mt-[3px] block text-[15px] leading-[1.45]">
                  Drag boxes where you want them. Coming soon.
                </span>
              </span>
              <span className="border border-dashed border-sb-ink-3 px-1.5 py-0.5 font-sb-mono text-[11px] font-semibold">
                SOON
              </span>
            </div>
          </div>
        </div>

        {trouble && (
          <p
            role="alert"
            className="mt-4 mb-0 border-2 border-sb-stamp bg-sb-stamp-fill px-3.5 py-3 text-[15px] font-semibold"
          >
            {trouble}
          </p>
        )}
        <div className="mt-6 flex items-center gap-[18px]">
          <Button
            variant="primary"
            disabled={busy}
            onClick={() => void use()}
            className="min-h-12 px-[22px] text-base"
          >
            {busy ? "Saving…" : `Use ${current.code}`}
          </Button>
          <Link
            href={stepHref("about")}
            className="inline-flex min-h-11 items-center px-1.5 text-base font-medium text-sb-ink underline hover:text-sb-stamp"
          >
            ← Back
          </Link>
        </div>
      </div>

      <section
        aria-label="Preview"
        className="flex min-h-[420px] min-w-0 flex-[1_1_min(560px,100%)] flex-col border-2 border-sb-ink bg-white"
      >
        <div className="flex flex-none items-center justify-between gap-3 bg-sb-ink px-3.5 py-2 font-sb-cond text-sm font-bold tracking-[.08em] text-sb-paper">
          <span>
            PREVIEW · {current.code} {current.name.toUpperCase()}
          </span>
          <span className="font-sb-mono text-xs font-medium tracking-normal">
            SAMPLE TEAMS · LIVE MODE
          </span>
        </div>
        {/* The picture is small on purpose: the whole board in a corner of the page. Nobody calls a game from it. */}
        <div className="min-h-0 flex-1 overflow-hidden text-[10.6px]">
          <SampleBoard
            key={`${sport}-${current.code}`}
            sport={sport}
            template={current.code}
          />
        </div>
      </section>
    </main>
  );
}
