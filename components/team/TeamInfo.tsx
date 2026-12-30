"use client";

import { Plus, Trash2 } from "lucide-react";
import { useRef, useState } from "react";
import { Button } from "@/components/ds/Button";
import { ColorLine } from "@/components/ds/ColorLine";
import { IconButton } from "@/components/ds/Rows";
import type { StoryText } from "@/lib/storylines/types";
import { MAX_COACH, MAX_STORYLINE_CHARS, MAX_TEAM_STORYLINES, type TeamNotes, type TeamNotesPatch } from "@/lib/teamNotes";

// =============================================================================
// The team's color (Jed, Dec 29), coach and storylines, under its name (Jed, Dec 3). Claude fills
// them from any upload that has them; here they're changed, added or removed,
// and each change saves when the line is left. Up to 8 storylines, each a
// short headline (answer 11). Under them, the storylines the team's stats and
// schedule give, there without a game scheduled (Jed, Dec 30). Lines, not
// boxes (SPEC). The live screen shows them only when they exist.
// =============================================================================

export type SaveTeamNotes = (patch: TeamNotesPatch) => Promise<{ ok: true; notes: TeamNotes } | { ok: false; message: string }>;

const line =
  "w-full border-0 border-b border-edge bg-transparent py-2 text-body text-ink placeholder:text-slate focus:border-azure focus:shadow-[0_1px_0_0_var(--sc-azure)] focus-visible:outline-none";

export function TeamInfo({ initial, stories = [], save }: { initial: TeamNotes; stories?: readonly (StoryText & { key: string })[]; save: SaveTeamNotes }) {
  const [coach, setCoach] = useState(initial.coach ?? "");
  // Each line keeps a key of its own, so deleting one never moves another's text or focus.
  const nextKey = useRef(initial.storylines.length);
  const [lines, setLines] = useState(() => initial.storylines.map((text, key) => ({ key, text })));
  const [saved, setSaved] = useState<TeamNotes>(initial);
  const [error, setError] = useState<string | null>(null);
  const [focusKey, setFocusKey] = useState<number | null>(null);

  async function send(patch: TeamNotesPatch) {
    const result = await save(patch);
    if (!result.ok) {
      setError(result.message);
      return;
    }
    setError(null);
    setSaved(result.notes);
  }

  function saveCoach() {
    const value = coach.replace(/\s+/g, " ").trim();
    if (value !== (saved.coach ?? "")) void send({ coach: value || null });
  }

  function saveLines(next: { key: number; text: string }[]) {
    const kept = next.map((l) => ({ ...l, text: l.text.replace(/\s+/g, " ").trim() })).filter((l) => l.text);
    setLines(kept);
    const texts = kept.map((l) => l.text);
    if (texts.join("\n") !== saved.storylines.join("\n")) void send({ storylines: texts });
  }

  function add() {
    const key = nextKey.current++;
    setLines((current) => [...current, { key, text: "" }]);
    setFocusKey(key);
  }

  const leaveOnEnter = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter") e.currentTarget.blur();
  };

  return (
    <section aria-label="Team color, coach and storylines" className="mt-6 grid max-w-[44rem] gap-6">
      <ColorLine label="Team color" value={saved.color} empty="No color yet, so the board shows gray" onChange={(color) => void send({ color })} />
      <div className="grid gap-1">
        <label className="grid gap-1">
          <span className="text-slate">Coach</span>
          <input
            className={line}
            value={coach}
            maxLength={MAX_COACH}
            placeholder="Dana Whitlow, 9th year, 171-98"
            aria-describedby="coach-hint"
            onChange={(e) => setCoach(e.target.value)}
            onBlur={saveCoach}
            onKeyDown={leaveOnEnter}
          />
        </label>
        <p id="coach-hint" className="text-slate">
          Name, years at the school and record, with commas between. It goes under the team&apos;s name on the board.
        </p>
      </div>
      <div>
        <h2 className="text-title font-light">Storylines</h2>
        <p className="mt-1 text-slate">Shown on the live board. Up to 8 short headlines. Claude also picks them up from your files.</p>
        {lines.length > 0 ? (
          <ul className="mt-2">
            {lines.map((l, i) => (
              <li key={l.key} className="flex items-center gap-2">
                <input
                  aria-label={`Storyline ${i + 1}`}
                  className={line}
                  value={l.text}
                  maxLength={MAX_STORYLINE_CHARS}
                  autoFocus={l.key === focusKey}
                  onChange={(e) => setLines((current) => current.map((c) => (c.key === l.key ? { ...c, text: e.target.value } : c)))}
                  onBlur={() => saveLines(lines)}
                  onKeyDown={leaveOnEnter}
                />
                <IconButton icon={Trash2} label={`Remove storyline ${i + 1}`} tone="danger" onClick={() => saveLines(lines.filter((c) => c.key !== l.key))} />
              </li>
            ))}
          </ul>
        ) : null}
        {lines.length < MAX_TEAM_STORYLINES ? (
          <Button variant="quiet" className="mt-2 gap-2 px-0" onClick={add}>
            <Plus aria-hidden className="size-5" />
            Add a storyline
          </Button>
        ) : null}
        {error ? (
          <p role="alert" className="mt-2 text-danger">
            {error}
          </p>
        ) : null}
        <h3 className="mt-6 text-lead font-medium">From this team&apos;s stats and schedule</h3>
        {stories.length > 0 ? (
          <>
            <p className="mt-1 text-slate">You pick which ones go on the board when you create a game.</p>
            <ul aria-label="Storylines from stats and schedule" className="mt-2">
              {stories.map((story) => (
                <li key={story.key} className="border-b border-rule py-2">
                  <span className="font-medium">{story.headline}</span>
                  {story.support ? <span className="block text-slate">{story.support}</span> : null}
                </li>
              ))}
            </ul>
          </>
        ) : (
          <p className="mt-1 text-slate">None yet. Drop in a schedule with scores or season stats below, and streaks, leaders and milestones show up here.</p>
        )}
      </div>
    </section>
  );
}
