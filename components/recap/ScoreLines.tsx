"use client";

import { useEffect, useEffectEvent, useRef, useState, type KeyboardEvent } from "react";
import { LineInput } from "@/components/ds/LineInput";
import type { RecapTeam } from "@/lib/recap/view";
import { whyNotSaved } from "@/lib/whyNotSaved";

// The final score (SPEC, Post-Game Screen; Jed, Dec 5): optional, each number
// on a line under its own team's name, in the order Games names the teams. It
// saves itself once both are typed, or once both are cleared; one number alone
// is never saved.

/** TUNING: how long after the last digit it saves by itself. */
const SAVE_AFTER_MS = 1000;

const digits = (value: string) => value.replace(/\D/g, "").slice(0, 3);
const shown = (score: number | null) => (score === null ? "" : String(score));

export function ScoreLines({
  teams,
  joiner,
  onSave,
}: {
  teams: readonly [RecapTeam, RecapTeam];
  joiner: "at" | "vs.";
  /** Both numbers, or both null to clear the score. Resolves false when it wasn't saved. */
  onSave: (first: number | null, second: number | null) => Promise<boolean>;
}) {
  const [values, setValues] = useState<[string, string]>([shown(teams[0].score), shown(teams[1].score)]);
  const [saved, setSaved] = useState<[string, string]>(values);
  const [note, setNote] = useState<string | null>(null);
  // What the line under the scores says when nothing just happened: a saved score isn't asked for again.
  const rest = saved[0] === "" ? "Type the final score, if you'd like." : values[0] === saved[0] && values[1] === saved[1] ? "Saved." : "\u00a0";
  /** The score being saved right now, so the same one isn't sent twice. */
  const inFlight = useRef<string | null>(null);

  async function save() {
    const [first, second] = values;
    if (first === saved[0] && second === saved[1]) return;
    if ((first === "") !== (second === "")) {
      setNote("Add both scores to save.");
      return;
    }
    // Enter and then leaving the lines is one save, not two.
    const sending = `${first}-${second}`;
    if (inFlight.current === sending) return;
    inFlight.current = sending;
    const ok = await onSave(first === "" ? null : Number(first), second === "" ? null : Number(second));
    if (inFlight.current === sending) inFlight.current = null;
    if (ok) setSaved([first, second]);
    setNote(ok ? (first === "" ? "Score removed." : "Saved.") : await whyNotSaved("That didn't save. Try again."));
  }

  // Both typed, and the keyboard still in the box: saved anyway, so a refresh or a closed tab doesn't lose it.
  const saveSoon = useEffectEvent(() => void save());
  useEffect(() => {
    if (values.includes("")) return;
    const timer = window.setTimeout(() => saveSoon(), SAVE_AFTER_MS);
    return () => window.clearTimeout(timer);
  }, [values]);

  const set = (index: 0 | 1, value: string) => {
    setNote(null);
    setValues((now) => (index === 0 ? [digits(value), now[1]] : [now[0], digits(value)]));
  };
  const onKey = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "Enter") void save();
  };

  return (
    <section aria-label="Final score">
      {/* Saved when the keyboard leaves both lines, so moving from one score to the other never asks for the second. */}
      <div
        className="flex flex-wrap items-start gap-x-8 gap-y-4"
        onBlur={(event) => {
          if (!event.currentTarget.contains(event.relatedTarget)) void save();
        }}
      >
        {teams.map((team, index) => (
          <div key={index} className="contents">
            {index === 1 ? <span className="pt-0.5 text-title font-light text-slate">{joiner}</span> : null}
            <LineInput
              label={team.name}
              labelClassName="text-title font-light text-ink"
              inputClassName="w-28 py-1 text-display font-light tabular-nums"
              inputMode="numeric"
              autoComplete="off"
              placeholder="—"
              value={values[index]}
              onChange={(event) => set(index as 0 | 1, event.target.value)}
              onKeyDown={onKey}
            />
          </div>
        ))}
      </div>
      <p role="status" className="mt-3 text-slate">
        {note ?? rest}
      </p>
    </section>
  );
}
