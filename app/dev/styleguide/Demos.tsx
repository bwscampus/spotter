"use client";

import { Trash2 } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useEffect, useState } from "react";
import { ProfileWindow } from "@/components/profile/ProfileWindow";
import { Button } from "@/components/ds/Button";
import { ChoicePill } from "@/components/ds/ChoicePill";
import { UploadRow } from "@/components/ds/Boxes";
import { EditableCell, UndoRedo } from "@/components/ds/Cells";
import { MotionRoot } from "@/components/ds/MotionRoot";
import { IconButton, SortHeading } from "@/components/ds/Rows";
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

/** The profile button and the profile window it opens (fake account; nothing is saved). The full sample is /dev/styleguide/profile. */
export function AccountDemo() {
  const ok = async () => true;
  return (
    <div className="flex items-center gap-4">
      <ProfileWindow initials="DR" data={null} actions={{ saveAboutYou: ok, setMode: ok, setEmails: ok, signOut: () => {}, deleteAccount: ok }} />
      <span className="text-slate">
        The profile button, top-right in the header. It opens the profile window (see{" "}
        <a href="/dev/styleguide/profile" className="text-azure underline">
          the sample
        </a>
        ).
      </span>
    </div>
  );
}

const pillSamples = [
  { label: "Football", soon: false },
  { label: "Basketball", soon: false },
  { label: "Soccer", soon: true },
  { label: "Other", soon: true },
];

/** Choice pills: solid, dotted (coming soon) and the small row, each tapped on and off. */
export function PillDemo() {
  const [picked, setPicked] = useState<string[]>(["Basketball", "Soccer"]);
  const flip = (label: string) => setPicked((p) => (p.includes(label) ? p.filter((x) => x !== label) : [...p, label]));
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap gap-2.5">
        {pillSamples.map((s) => (
          <ChoicePill key={s.label} soon={s.soon} selected={picked.includes(s.label)} onClick={() => flip(s.label)}>
            {s.label}
          </ChoicePill>
        ))}
      </div>
      <div className="flex flex-wrap gap-2">
        {["PA", "Play-by-play", "Color"].map((label) => (
          <ChoicePill key={label} size="small" selected={picked.includes(label)} onClick={() => flip(label)}>
            {label}
          </ChoicePill>
        ))}
      </div>
    </div>
  );
}

/** A list's sortable heading, a row's Delete, the undo and redo arrows, and a cell you click to edit. */
export function RowsDemo() {
  const [sorted, setSorted] = useState<"asc" | "desc">("desc");
  const [year, setYear] = useState("Sr.");
  return (
    <div className="flex flex-wrap items-center gap-10">
      <SortHeading label="Last updated" sorted={sorted} onSort={() => setSorted((s) => (s === "asc" ? "desc" : "asc"))} />
      <SortHeading label="Games called" sorted={null} onSort={() => undefined} />
      <IconButton icon={Trash2} label="Delete Lakeview Lakers" tone="danger" />
      <UndoRedo onUndo={() => setYear("Sr.")} onRedo={() => setYear("Jr.")} canUndo={year !== "Sr."} canRedo={year === "Sr."} />
      <div className="w-40">
        <EditableCell oneLine label="Marcus Okafor's year" fields={[{ key: "year", label: "Year", value: year }]} onSave={(v) => setYear(v.year)}>
          {year}
        </EditableCell>
      </div>
    </div>
  );
}
