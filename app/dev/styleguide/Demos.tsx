"use client";

import { AnimatePresence, motion } from "motion/react";
import { useEffect, useState } from "react";
import { AccountWindow } from "@/components/ds/AccountWindow";
import { Button } from "@/components/ds/Button";
import { UploadRow } from "@/components/ds/Boxes";
import { MotionRoot } from "@/components/ds/MotionRoot";
import { Switch } from "@/components/ds/Switch";
import { LineTabs } from "@/components/ds/Tabs";
import { presets, type PresetName } from "@/lib/motion/presets";
import { samplePeriods, type SamplePeriod } from "./sample";

const modes = ["Light", "Night booth"] as const;

/** Switches the whole page between light and Night booth by setting data-mode on <html>. */
export function ModeSwitch() {
  const [mode, setMode] = useState<(typeof modes)[number]>("Light");
  useEffect(() => {
    const html = document.documentElement;
    if (mode === "Night booth") html.dataset.mode = "night";
    else delete html.dataset.mode;
    return () => {
      delete html.dataset.mode;
    };
  }, [mode]);
  return <LineTabs options={modes} value={mode} onChange={setMode} label="Colour mode" />;
}

export function PeriodDemo() {
  const [period, setPeriod] = useState<SamplePeriod>("1m");
  return <LineTabs options={samplePeriods} value={period} onChange={setPeriod} label="Time period" />;
}

export function SwitchDemo() {
  const [on, setOn] = useState(true);
  return <Switch label="Reminder emails" checked={on} onChange={setOn} />;
}

export function UploadDemo() {
  const [dragging, setDragging] = useState(false);
  return (
    <div className="flex flex-col gap-4">
      <UploadRow
        title="Drop rosters, stats or schedules here"
        hint="PDFs, photos, spreadsheets or pasted text. Files are read, then deleted."
        dragging={dragging}
      />
      <Switch label="Show the dragging state" checked={dragging} onChange={setDragging} className="self-start" />
    </div>
  );
}

/** Each motion preset, shown on a small panel the person opens and closes. */
export function MotionDemo() {
  const [shown, setShown] = useState<PresetName | null>(null);
  const names = Object.keys(presets) as PresetName[];
  return (
    <MotionRoot>
      <div className="flex flex-wrap gap-3">
        {names.map((name) => (
          <Button
            key={name}
            variant={shown === name ? "primary" : "glass"}
            onClick={() => setShown(shown === name ? null : name)}
            aria-pressed={shown === name}
          >
            {name}
          </Button>
        ))}
      </div>
      <div className="mt-6 min-h-[104px]">
        <AnimatePresence mode="wait">
          {shown ? (
            <motion.div key={shown} variants={presets[shown]} initial="hidden" animate="shown" exit="exit" className="frosted rounded-glass px-8 py-6">
              The “{shown}” preset. Click the button again to close it.
            </motion.div>
          ) : null}
        </AnimatePresence>
      </div>
    </MotionRoot>
  );
}

/** The profile button and the account window it opens (fake account; Sign out does nothing here). */
export function AccountDemo() {
  return (
    <div className="flex items-center gap-4">
      <AccountWindow initials="DR" email="dana.reyes@example.com" onSignOut={() => {}} />
      <span className="text-slate">The profile button, top-right in the header. It opens the account window.</span>
    </div>
  );
}
