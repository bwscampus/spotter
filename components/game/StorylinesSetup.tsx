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

/** What's typed in an open form: the change it makes, or "fix" while it can't be saved as it is. */
export type StoryDraft = SetupChange | "fix";
export type StoryDrafts = Readonly<Record<string, StoryDraft>>;

const wordCount = (headline: string) => `${wordsIn(headline)} of ${MAX_HEADLINE_WORDS} words`;

function StoryForm({
  initial,
  abouts,
  submit,
  tried: asked = false,
  onSubmit,
  onDraft,
  onCancel,
  toChange,
}: {
  initial: StoryText & { about?: string };
  /** Who it can be about, for a new one; none when editing. */
  abouts?: readonly StoryAbout[];
  submit: string;
  /** Something was pressed that needs this finished first: say what's missing. */
  tried?: boolean;
  onSubmit: (change: SetupChange) => void;
  /** What's typed so far, so nothing pressed elsewhere can drop it; null when it's as it started. */
  onDraft: (draft: StoryDraft | null) => void;
  onCancel: () => void;
  toChange: (text: StoryText, about: StoryAbout | null) => SetupChange;
}) {
  const [text, setText] = useState<StoryText>({ headline: initial.headline, support: initial.support });
  const [about, setAbout] = useState(initial.about ?? abouts?.[0]?.value ?? "");
  const [tried, setTried] = useState(false);
  const check = checkText(text);
  const id = useId();
  const changeOf = (now: StoryText, who: string) =>
    toChange({ headline: now.headline.trim().replace(/\s+/g, " "), support: now.support.trim() }, abouts?.find((a) => a.value === who) ?? null);
  const type = (now: StoryText, who = about) => {
    setText(now);
    setAbout(who);
    const untouched = now.headline.trim() === initial.headline.trim() && now.support.trim() === initial.support.trim();
    onDraft(untouched ? null : checkText(now).ok ? changeOf(now, who) : "fix");
  };
  return (
    <form
      aria-labelledby={`${id}-title`}
      className="grid gap-4 py-2"
      onSubmit={(event) => {
        event.preventDefault();
        setTried(true);
        if (!check.ok) return;
        onSubmit(changeOf(text, about));
      }}
    >
      <p id={`${id}-title`} className="sr-only">
        {submit}
      </p>
      {abouts ? <LineSelect label="About" value={about} onChange={(e) => type(text, e.target.value)} options={abouts} /> : null}
      <LineInput
        label="Headline"
        value={text.headline}
        onChange={(e) => type({ ...text, headline: e.target.value })}
        hint={wordCount(text.headline)}
        error={check.headline ?? ((tried || asked) && wordsIn(text.headline) === 0 ? "Write a headline." : undefined)}
        autoFocus
      />
      <LineInput label="Support line" value={text.support} onChange={(e) => type({ ...text, support: e.target.value })} error={check.support} />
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
  tried,
  onEdit,
  onDraft,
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
  tried: boolean;
  onEdit: (on: boolean) => void;
  onDraft: (draft: StoryDraft | null) => void;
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
            tried={tried}
            toChange={(text) => ({ kind: "edit", key, text })}
            onDraft={onDraft}
            onCancel={() => onEdit(false)}
            onSubmit={(change) => {
              onChange(change);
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

/** The add form's place among the drafts; every other form goes by its storyline's key. */
const ADDING = "new";

/** The setup with what's typed in open forms in it, or null when one of them can't be saved as it is. */
export function withDrafts(rows: readonly Storyline[], setup: StorylineSetup | null, drafts: readonly StoryDraft[]): StorylineSetup | null {
  let next = setup;
  for (const draft of drafts) {
    if (draft === "fix") return null;
    next = change(rows, next, draft);
  }
  return next;
}

export function StorylinesSetup({
  rows,
  setup,
  abouts,
  onChange,
  onDrafts,
  unfinished = false,
  startEditing = null,
  startAdding = false,
}: {
  /** The game's storylines, worked out from both teams' uploads. */
  rows: readonly Storyline[];
  /** The announcer's choices so far; null keeps the list's own (each team's top 12 pinned). */
  setup: StorylineSetup | null;
  abouts: readonly StoryAbout[];
  onChange: (setup: StorylineSetup) => void;
  /** What's typed in open forms and not saved yet, by form. */
  onDrafts?: (drafts: StoryDrafts) => void;
  /** Schedule or Start was pressed with a form open that can't be saved as it is. */
  unfinished?: boolean;
  /** For the mockups: a row open for editing, or the add form open. */
  startEditing?: string | null;
  startAdding?: boolean;
}) {
  const [editing, setEditing] = useState<string | null>(startEditing);
  const [adding, setAdding] = useState(startAdding);
  const [open, setOpen] = useState(startAdding || startEditing !== null);
  const listId = useId();
  const [made, setMade] = useState(0);
  // Keeps this visit's own storylines apart from ones added on another day.
  const [opened] = useState(() => Date.now().toString(36));
  const { pinned, unpinned, hidden } = arrange(rows, setup);
  const [drafts, setDrafts] = useState<StoryDrafts>({});
  const [tried, setTried] = useState(false);
  const draft = (form: string, next: StoryDraft | null) => {
    const now = { ...drafts };
    if (next) now[form] = next;
    else delete now[form];
    setDrafts(now);
    onDrafts?.(now);
  };
  const apply = (what: SetupChange) => onChange(change(rows, setup, what));
  /** Keeps what's typed in the open forms before they close. False when one still needs fixing, and it says so. */
  const keep = (forms: readonly string[]) => {
    const typed = forms.flatMap((form) => drafts[form] ?? []);
    if (typed.includes("fix")) {
      setTried(true);
      return false;
    }
    if (typed.length > 0) {
      onChange(withDrafts(rows, setup, typed)!);
      const left = Object.fromEntries(Object.entries(drafts).filter(([form]) => !forms.includes(form)));
      setDrafts(left);
      onDrafts?.(left);
      if (forms.includes(ADDING) && drafts[ADDING]) setMade(made + 1);
    }
    setTried(false);
    return true;
  };
  const edit = (key: string | null) => {
    if (key && editing && !keep([editing])) return;
    if (!key && editing) draft(editing, null);
    setEditing(key);
  };
  const review = () => {
    if (open && !keep([ADDING, ...(editing ? [editing] : [])])) return;
    setOpen(!open);
    if (open) setEditing(null);
    setAdding(empty && !open);
  };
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
        tried={tried || unfinished}
        onEdit={(on) => edit(on ? row.key : null)}
        onDraft={(next) => draft(row.key, next)}
        onChange={apply}
      />
    ));

  return (
    <section aria-label="Storylines" className="mt-section max-w-[64rem]">
      <div className="flex flex-wrap items-center justify-between gap-x-8 gap-y-3">
        <div className="min-w-0 max-w-[44rem] flex-1 basis-72">
          <h2 className="text-title font-light">
            {pinned.length === 0 ? "No storylines on the board" : `${pinned.length} ${pinned.length === 1 ? "storyline" : "storylines"} on the board`}
          </h2>
          <p className="mt-1 text-slate">
            {empty
              ? "They come from each team’s stats and schedule, and neither has any yet. Upload them on the team’s page, or add your own."
              : "Picked from both teams’ uploads. Change them any time before the game."}
          </p>
        </div>
        <Button variant="glass" aria-expanded={open} aria-controls={listId} onClick={review}>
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
                  tried={tried || unfinished}
                  onDraft={(next) => draft(ADDING, next)}
                  onCancel={() => {
                    draft(ADDING, null);
                    setAdding(false);
                  }}
                  toChange={(text, about) => {
                    const who = about ?? abouts[0];
                    return {
                      kind: "add",
                      row: {
                        key: `yours:${opened}:${made}`,
                        kind: "yours",
                        side: who?.side ?? "both",
                        playerId: who?.playerId ?? null,
                        who: who?.who ?? null,
                        about: who?.label ?? "Both teams",
                        ...text,
                        source: "Your note",
                      },
                    };
                  }}
                  onSubmit={(what) => {
                    draft(ADDING, null);
                    apply(what);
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
