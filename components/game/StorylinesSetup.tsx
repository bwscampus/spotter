"use client";

import { MAX_HEADLINE_CHARS } from "@/lib/storylines/clean";
import { ArrowDown, ArrowUp, EyeOff, Pencil } from "lucide-react";
import { useId, useState } from "react";
import { Button } from "@/components/ds/Button";
import { LineInput, LineSelect } from "@/components/ds/LineInput";
import { IconButton } from "@/components/ds/Rows";
import { arrange, change, type SetupChange } from "@/lib/storylines/setup";
import {
  KIND_LABELS,
  MAX_HEADLINE_WORDS,
  MAX_SUPPORT_CHARS,
  PINNED_PER_TEAM,
  storiesOn,
  wordsIn,
  type StoryAbout,
  type StorySide,
  type Storyline,
  type StorylineSetup,
  type StoryText,
} from "@/lib/storylines/types";
import { cn } from "@/lib/utils";

// =============================================================================
// Create Game's Storylines (Phase 5, Jed, Dec 4), under "Same or similar
// names": what the two teams' uploads say, worked out in code. Each team has a
// storyline board on the live screen (Jed, Dec 27), so each has a list here:
// its pinned ones are the board, in this order (numbered, because the order is
// the board's), up to 12; the rest wait below, and hidden ones at the end.
// Each can be edited, and the announcer can add their own. Folded into one
// line, "13 storylines on the board", until Review is pressed (Jed, Dec 30):
// they're already chosen, and the list ran the page to four screens.
// =============================================================================

export type { StoryAbout };

/** Checks a headline and support line: the words they'll see under the field, and whether it can be saved. */
function checkText(text: StoryText): { headline: string | undefined; support: string | undefined; ok: boolean } {
  const words = wordsIn(text.headline);
  const headline =
    words > MAX_HEADLINE_WORDS
      ? `${MAX_HEADLINE_WORDS} words at most. This has ${words}.`
      : text.headline.trim().length > MAX_HEADLINE_CHARS
        ? `${MAX_HEADLINE_CHARS} characters at most.`
        : undefined;
  const support = text.support.trim().length > MAX_SUPPORT_CHARS ? `${MAX_SUPPORT_CHARS} characters at most.` : undefined;
  return { headline, support, ok: words > 0 && !headline && !support };
}

const wordCount = (headline: string) => `${wordsIn(headline)} of ${MAX_HEADLINE_WORDS} words`;

function StoryForm({
  initial,
  abouts,
  submit,
  onSubmit,
  onCancel,
}: {
  initial: StoryText & { about?: string };
  /** Who it can be about, for a new one; none when editing. */
  abouts?: readonly StoryAbout[];
  submit: string;
  onSubmit: (text: StoryText, about: StoryAbout | null) => void;
  onCancel: () => void;
}) {
  const [text, setText] = useState<StoryText>({ headline: initial.headline, support: initial.support });
  const [about, setAbout] = useState(initial.about ?? abouts?.[0]?.value ?? "");
  const [tried, setTried] = useState(false);
  const check = checkText(text);
  const id = useId();
  return (
    <form
      aria-labelledby={`${id}-title`}
      className="grid gap-4 py-2"
      onSubmit={(event) => {
        event.preventDefault();
        setTried(true);
        if (!check.ok) return;
        onSubmit({ headline: text.headline.trim().replace(/\s+/g, " "), support: text.support.trim() }, abouts?.find((a) => a.value === about) ?? null);
      }}
    >
      <p id={`${id}-title`} className="sr-only">
        {submit}
      </p>
      {abouts ? <LineSelect label="About" value={about} onChange={(e) => setAbout(e.target.value)} options={abouts} /> : null}
      <LineInput
        label="Headline"
        value={text.headline}
        onChange={(e) => setText({ ...text, headline: e.target.value })}
        hint={wordCount(text.headline)}
        error={check.headline ?? (tried && wordsIn(text.headline) === 0 ? "Write a headline." : undefined)}
        autoFocus
      />
      <LineInput label="Support line" value={text.support} onChange={(e) => setText({ ...text, support: e.target.value })} error={check.support} />
      <div className="flex gap-3">
        <Button type="submit" variant="glass">
          {submit}
        </Button>
        <Button variant="quiet" onClick={onCancel}>
          Cancel
        </Button>
      </div>
    </form>
  );
}

function StoryRow({
  row,
  place,
  pinned,
  hidden,
  canPin,
  first,
  last,
  editing,
  onEdit,
  onChange,
}: {
  row: Storyline;
  /** Its place on the board (pinned ones), else null. */
  place: number | null;
  pinned: boolean;
  hidden: boolean;
  canPin: boolean;
  first: boolean;
  last: boolean;
  editing: boolean;
  onEdit: (on: boolean) => void;
  onChange: (what: SetupChange) => void;
}) {
  const key = row.key;
  return (
    <li className="grid grid-cols-[2.5rem_minmax(0,1fr)_auto] gap-x-4 border-b border-rule py-4">
      <span className="pt-0.5 text-title font-light text-slate tabular-nums" aria-hidden={place === null}>
        {place ?? ""}
      </span>
      {editing ? (
        <div className="col-span-2">
          <StoryForm
            initial={row}
            submit="Save"
            onCancel={() => onEdit(false)}
            onSubmit={(text) => {
              onChange({ kind: "edit", key, text });
              onEdit(false);
            }}
          />
        </div>
      ) : (
        <>
          <div className={cn("min-w-0", hidden && "text-slate")}>
            <p className={cn("text-lead", !hidden && "text-ink")}>{row.headline}</p>
            {row.support ? <p className="text-slate">{row.support}</p> : null}
            <p className="mt-1 flex flex-wrap items-baseline gap-x-4 gap-y-1 text-slate">
              <span className="rounded-pill border border-rule px-2.5 text-ink">{KIND_LABELS[row.kind]}</span>
              <span>{row.about}</span>
              {row.kind === "yours" ? null : <span>From {row.source}</span>}
            </p>
          </div>
          <div className="flex items-start gap-1">
            {hidden ? (
              <Button variant="quiet" onClick={() => onChange({ kind: "show", key })}>
                Show again
              </Button>
            ) : (
              <>
                <Button
                  variant="quiet"
                  className="min-w-[5.5rem]"
                  disabled={!pinned && !canPin}
                  aria-pressed={pinned}
                  onClick={() => onChange({ kind: pinned ? "unpin" : "pin", key })}
                >
                  {pinned ? "Unpin" : "Pin"}
                </Button>
                <IconButton
                  icon={ArrowUp}
                  label={`Move “${row.headline}” up`}
                  disabled={first}
                  className="disabled:opacity-30"
                  onClick={() => onChange({ kind: "up", key })}
                />
                <IconButton
                  icon={ArrowDown}
                  label={`Move “${row.headline}” down`}
                  disabled={last}
                  className="disabled:opacity-30"
                  onClick={() => onChange({ kind: "down", key })}
                />
                <IconButton icon={Pencil} label={`Edit “${row.headline}”`} onClick={() => onEdit(true)} />
                <IconButton icon={EyeOff} label={`Hide “${row.headline}”`} onClick={() => onChange({ kind: "hide", key })} />
              </>
            )}
          </div>
        </>
      )}
    </li>
  );
}

export function StorylinesSetup({
  rows,
  setup,
  abouts,
  onChange,
  startEditing = null,
  startAdding = false,
}: {
  /** The game's storylines, worked out from both teams' uploads. */
  rows: readonly Storyline[];
  /** The announcer's choices so far; null keeps the list's own (each team's top 12 pinned). */
  setup: StorylineSetup | null;
  abouts: readonly StoryAbout[];
  onChange: (setup: StorylineSetup) => void;
  /** For the mockups: a row open for editing, or the add form open. */
  startEditing?: string | null;
  startAdding?: boolean;
}) {
  const [editing, setEditing] = useState<string | null>(startEditing);
  const [adding, setAdding] = useState(startAdding);
  const [open, setOpen] = useState(startAdding || startEditing !== null);
  const listId = useId();
  const [made, setMade] = useState(0);
  const { pinned, unpinned, hidden } = arrange(rows, setup);
  const apply = (what: SetupChange) => onChange(change(rows, setup, what));
  const empty = pinned.length + unpinned.length + hidden.length === 0;

  const nameOf = (side: StorySide) => abouts.find((about) => about.side === side && !about.playerId)?.label ?? (side === "home" ? "Home team" : "Visitors");

  const group = (list: Storyline[], opts: { pinned: boolean; hidden: boolean; full?: boolean }) =>
    list.map((row, i) => (
      <StoryRow
        key={row.key}
        row={row}
        place={opts.pinned ? i + 1 : null}
        pinned={opts.pinned}
        hidden={opts.hidden}
        canPin={!opts.full}
        first={i === 0}
        last={i === list.length - 1}
        editing={editing === row.key}
        onEdit={(on) => setEditing(on ? row.key : null)}
        onChange={apply}
      />
    ));

  return (
    <section aria-label="Storylines" className="mt-section max-w-[64rem]">
      <div className="flex flex-wrap items-center justify-between gap-x-8 gap-y-3">
        <div className="min-w-0 max-w-[44rem] flex-1">
          <h2 className="text-title font-light">
            {pinned.length === 0 ? "No storylines on the board" : `${pinned.length} ${pinned.length === 1 ? "storyline" : "storylines"} on the board`}
          </h2>
          <p className="mt-1 text-slate">
            {empty
              ? "They come from each team’s stats and schedule, and neither has any yet. Upload them on the team’s page, or add your own."
              : "Picked from both teams’ uploads. Change them any time before the game."}
          </p>
        </div>
        <Button variant="glass" aria-expanded={open} aria-controls={listId} onClick={() => (setOpen(!open), empty && setAdding(!open))}>
          {open ? "Done" : empty ? "Add your own" : "Review"}
        </Button>
      </div>
      {open ? (
        <div id={listId}>
          {empty ? null : (
            <p className="mt-block text-slate">
              Each team has its own storyline board on the live screen, and the pinned ones show there in this order. One about both teams goes on the home
              team&rsquo;s.
            </p>
          )}
          {!empty ? (
            <>
              {(["away", "home"] as const).map((side) => {
                const [on, off] = [storiesOn(pinned, side), storiesOn(unpinned, side)];
                const name = nameOf(side);
                return (
                  <section key={side} aria-label={`${name} storylines`} className="mt-block">
                    <div className="flex items-baseline justify-between gap-4">
                      <h3 className="text-lead">{name}</h3>
                      <p className="text-slate tabular-nums" aria-live="polite">
                        {on.length} of {PINNED_PER_TEAM} pinned
                      </p>
                    </div>
                    {on.length ? (
                      <ol className="mt-2 border-t border-rule">{group(on, { pinned: true, hidden: false })}</ol>
                    ) : (
                      <p className="mt-2 border-t border-rule py-4 text-slate">
                        Nothing pinned, so this team has no storyline board. The players get the room.
                      </p>
                    )}
                    {off.length ? (
                      <>
                        <h4 className="mt-6 text-slate">Not pinned</h4>
                        <ul className="mt-2 border-t border-rule">{group(off, { pinned: false, hidden: false, full: on.length >= PINNED_PER_TEAM })}</ul>
                      </>
                    ) : null}
                  </section>
                );
              })}
              {hidden.length ? (
                <>
                  <h3 className="mt-block text-lead">Hidden</h3>
                  <ul className="mt-2 border-t border-rule">{group(hidden, { pinned: false, hidden: true })}</ul>
                </>
              ) : null}
            </>
          ) : null}

          <div className="mt-6">
            {adding ? (
              <div className="max-w-[40rem]">
                <h3 className="text-lead">Add your own</h3>
                <StoryForm
                  initial={{ headline: "", support: "" }}
                  abouts={abouts}
                  submit="Add storyline"
                  onCancel={() => setAdding(false)}
                  onSubmit={(text, about) => {
                    const who = about ?? abouts[0];
                    apply({
                      kind: "add",
                      row: {
                        key: `yours:${Date.now().toString(36)}:${made}`,
                        kind: "yours",
                        side: who?.side ?? "both",
                        playerId: who?.playerId ?? null,
                        who: who?.who ?? null,
                        about: who?.label ?? "Both teams",
                        ...text,
                        source: "Your note",
                      },
                    });
                    setMade(made + 1);
                    setAdding(false);
                  }}
                />
              </div>
            ) : (
              <Button variant="glass" onClick={() => setAdding(true)}>
                Add your own
              </Button>
            )}
          </div>
        </div>
      ) : null}
    </section>
  );
}
