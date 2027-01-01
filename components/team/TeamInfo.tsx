"use client";

import { Plus, Trash2 } from "lucide-react";
import { useRef, useState } from "react";
import { Button } from "@/components/ds/Button";
import { ColorLine } from "@/components/ds/ColorLine";
import { IconButton } from "@/components/ds/Rows";
import { cn } from "@/lib/utils";
import { noteWords, type TeamCard } from "@/lib/yourBoard/contents";
import type { StoryText } from "@/lib/storylines/types";
import { useAtLimit } from "@/components/ds/useAtLimit";
import { MAX_COACH, MAX_STORYLINE_CHARS, MAX_TEAM_STORYLINES, type TeamNotes, type TeamNotesPatch } from "@/lib/teamNotes";

// =============================================================================
// The team's color (Jed, Dec 29), coach, storylines, and the team stats and
// other boxes its files had, to the right of its players (Jed, Dec 30; on a
// narrow window, under them). StatCast fills them
// from any upload that has them; here they're changed, added or removed,
// and each change saves when the line is left. Up to 8 storylines, each a
// short headline (answer 11). Under them, the storylines the team's stats and
// schedule give, there without a game scheduled (Jed, Dec 30). Lines, not
// boxes (SPEC). The live screen shows them only when they exist.
// =============================================================================

export type SaveTeamNotes = (patch: TeamNotesPatch) => Promise<{ ok: true; notes: TeamNotes } | { ok: false; message: string }>;

const line =
  "w-full border-0 border-b border-edge bg-transparent py-2 text-body text-ink placeholder:text-slate focus:border-azure focus:shadow-[0_1px_0_0_var(--sc-azure)] focus-visible:outline-none";

/** One of the boxes its files had, as they said it. */
function CardWords({ card }: { card: TeamCard }) {
  return (
    <>
      {card.lines.map((said, i) => (
        <p key={i} className="py-1.5 break-words">
          {noteWords(said)}
        </p>
      ))}
      {card.table ? (
        <table className="w-full tabular-nums">
          {card.table.cols.length ? (
            <thead>
              <tr className="text-slate">
                {card.table.cols.map((col, i) => (
                  <th key={i} scope="col" className={cn("py-1.5 pl-2 font-normal first:pl-0", i ? "text-right" : "text-left")}>
                    {col}
                  </th>
                ))}
              </tr>
            </thead>
          ) : null}
          <tbody>
            {card.table.rows.map((row, i) => (
              <tr key={i} className="border-t border-rule first:border-t-0">
                {row.map((cell, n) =>
                  n ? (
                    <td key={n} className="py-1.5 pl-2 text-right">
                      {cell}
                    </td>
                  ) : (
                    <th key={n} scope="row" className="py-1.5 text-left font-normal break-words">
                      {cell}
                    </th>
                  ),
                )}
              </tr>
            ))}
          </tbody>
        </table>
      ) : null}
    </>
  );
}

type Part = "color" | "coach" | "storylines" | "info";

function NotSaved({ error, part }: { error: { part: Part; message: string } | null; part: Part }) {
  if (error?.part !== part) return null;
  return (
    <p role="alert" className="mt-1 text-danger">
      {error.message}
    </p>
  );
}

export function TeamInfo({ initial, stories = [], save }: { initial: TeamNotes; stories?: readonly (StoryText & { key: string })[]; save: SaveTeamNotes }) {
  const [coach, setCoach] = useState(initial.coach ?? "");
  // Each line keeps a key of its own, so deleting one never moves another's text or focus.
  const nextKey = useRef(initial.storylines.length);
  const [lines, setLines] = useState(() => initial.storylines.map((text, key) => ({ key, text })));
  const [saved, setSaved] = useState<TeamNotes>(initial);
  /** Why the last change didn't save, said under the part it was made in. */
  const [error, setError] = useState<{ part: Part; message: string } | null>(null);
  const [focusKey, setFocusKey] = useState<number | null>(null);
  const limit = useAtLimit(MAX_STORYLINE_CHARS);

  // One after another: a removed storyline can't come back because the save before it landed last.
  const queue = useRef<Promise<void>>(Promise.resolve());
  function send(part: Part, patch: TeamNotesPatch): Promise<void> {
    queue.current = queue.current.then(() => sendNow(part, patch));
    return queue.current;
  }
  async function sendNow(part: Part, patch: TeamNotesPatch) {
    const result = await save(patch);
    if (!result.ok) {
      setError({ part, message: result.message });
      return;
    }
    setError(null);
    setSaved(result.notes);
  }

  // One box at a time: a second press would take off the box that moved into its place.
  const removing = useRef(false);
  async function removeCard(at: number, title: string) {
    if (removing.current) return;
    removing.current = true;
    try {
      await send("info", { removeCard: { at, title } });
    } finally {
      removing.current = false;
    }
  }

  function saveCoach() {
    const value = coach.replace(/\s+/g, " ").trim();
    if (value !== (saved.coach ?? "")) void send("coach", { coach: value || null });
  }

  function saveLines(next: { key: number; text: string }[]) {
    const kept = next.map((l) => ({ ...l, text: l.text.replace(/\s+/g, " ").trim() })).filter((l) => l.text);
    setLines(kept);
    const texts = kept.map((l) => l.text);
    if (texts.join("\n") !== saved.storylines.join("\n")) void send("storylines", { storylines: texts });
  }

  function add() {
    const key = nextKey.current++;
    setLines((current) => [...current, { key, text: "" }]);
    setFocusKey(key);
  }

  const leaveOnEnter = (e: React.KeyboardEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    if (e.key !== "Enter") return;
    e.preventDefault();
    e.currentTarget.blur();
  };

  return (
    <section aria-label="About the team" className="grid max-w-[44rem] min-w-0 content-start gap-6">
      <div className="grid gap-1">
        <ColorLine label="Team color" value={saved.color} empty="No color yet, so the board shows gray" onChange={(color) => void send("color", { color })} />
        <NotSaved error={error} part="color" />
      </div>
      <div className="grid gap-1">
        <label className="grid gap-1">
          <span className="text-slate">Coach</span>
          <input
            className={line}
            value={coach}
            maxLength={MAX_COACH}
            placeholder='Like "Dana Whitlow, 9th year, 171-98"'
            aria-describedby="coach-hint"
            onChange={(e) => setCoach(e.target.value)}
            onBlur={saveCoach}
            onKeyDown={leaveOnEnter}
          />
        </label>
        <p id="coach-hint" className="text-slate">
          Name, years at the school and record, with commas between. It goes under the team&apos;s name on the board.
        </p>
        <NotSaved error={error} part="coach" />
      </div>
      <div>
        <h2 className="text-title font-light">Storylines</h2>
        <p className="mt-1 text-slate">Shown on the live board. Up to 8 short headlines. StatCast also picks them up from your files.</p>
        {lines.length > 0 ? (
          <ul className="mt-2">
            {lines.map((l, i) => (
              <li key={l.key} className="flex items-start gap-1">
                {/* Grows with its words, so a headline is never cut off. */}
                <textarea
                  rows={1}
                  aria-label={`Storyline ${i + 1}`}
                  className={cn(line, "block resize-none [field-sizing:content]")}
                  value={l.text}
                  maxLength={MAX_STORYLINE_CHARS}
                  autoFocus={l.key === focusKey}
                  onChange={(e) => setLines((current) => current.map((c) => (c.key === l.key ? { ...c, text: e.target.value } : c)))}
                  onInput={limit.onInput}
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
        {limit.note ? (
          <p role="status" className="mt-1 text-slate">
            {limit.note}
          </p>
        ) : null}
        <NotSaved error={error} part="storylines" />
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
          <p className="mt-1 text-slate">None yet. Drop in a schedule with scores or season stats, and streaks, leaders and milestones show up here.</p>
        )}
      </div>
      <section aria-label="Team info">
        <h2 className="text-title font-light">Team info</h2>
        <p className="mt-1 text-slate">
          {saved.cards.length
            ? "From your files. Press Compare on the board for the two teams side by side and the rest of this. A printed board has all of it."
            : "Team stats or score by quarter in a file you add show up here and on the board, with the two teams compared."}
        </p>
        <NotSaved error={error} part="info" />
        {saved.cards.map((card, at) => (
          <section key={`${at}-${card.title}`} aria-label={card.title} className="mt-4">
            <div className="flex items-center justify-between gap-2 border-b border-edge">
              <h3 className="font-medium">{card.title}</h3>
              <IconButton icon={Trash2} label={`Remove ${card.title}`} tone="danger" onClick={() => void removeCard(at, card.title)} />
            </div>
            <CardWords card={card} />
          </section>
        ))}
      </section>
    </section>
  );
}
