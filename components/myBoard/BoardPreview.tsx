"use client";

import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, Undo2, X } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { Button } from "@/components/ds/Button";
import { LineArea, LineInput, LineSelect } from "@/components/ds/LineInput";
import { Working } from "@/components/ds/Working";
import { BOARD_NAME_MAX, type SavedBoard } from "@/lib/live/template";
import { blankGame, type BoardGame } from "@/lib/practice/blankGame";
import { sportLabel } from "@/lib/rosters/types";
import type { BoardTeams } from "@/lib/server/repo/live";
import { useLeaveWarning } from "@/lib/useLeaveWarning";
import { redoing as redoWait } from "@/lib/waiting";
import { adding, canRemove, edit, editable, steps, type Add, type Op } from "@/lib/yourBoard/edit";
import { addableFor } from "@/lib/yourBoard/draws";
import type { BoardLayout } from "@/lib/yourBoard/layout";
import { BoardWithNotes, spotKey, type Spot } from "./BoardWithNotes";
import type { BoardAnswer, BoardChange } from "./readBoard";

// The board as it was read, and how to put it right (Jed, Dec 28: "Give
// feedback for regeneration. They can select any box and comment or just give
// general stuff"): a box that's clicked can be moved, sized or taken off right
// there (Jed, Dec 29: "Edit board doesn't really work and it needs to"), and
// anything else is a note the AI makes the change from. Every change can be
// undone. It's drawn blank until two saved teams are picked (Jed, Dec 29). A
// saved board opens here again to edit.

/** Each redo is another paid call. */
export const MAX_REDOS = 20;
const NOTE_MAX = 300;
const NOTES_MAX = 20;
const MOVES = [
  ["up", "Move up", ArrowUp],
  ["down", "Move down", ArrowDown],
  ["left", "Move left", ArrowLeft],
  ["right", "Move right", ArrowRight],
] as const;
const ADD_NAMES: Record<Add, string> = {
  storylines: "Storylines",
  matchup: "Matchup",
  coach: "Coach",
  staff: "Coaching staff",
  stats: "Team stats",
  quarters: "Score by period",
  results: "Results",
  last: "Last game",
  next: "Next game",
  upcoming: "Next two games",
  schedule: "Schedule",
  leaders: "Leaders",
  starters: "Starters",
  notes: "Team notes",
};

type Note = { id: number; spot: Spot | null; text: string };
/** The board as it stands: after an upload, a change made here, or a redo with what was asked for and what couldn't be done. */
export type Try = { layout: SavedBoard["template"]; asked: string[]; notDone: string[]; /** For a change made here: the notes before it. */ before?: Note[] };

const LEAVE = "This board isn't saved. Leave without saving?";
const UNUSED = "Your notes haven't changed the board yet: Redo my board does that. Save it as it is?";
const LEAVE_CHANGES = "Your changes to this board aren't saved. Leave without saving?";

/** One of the account's teams, to see the board with. */
export type SavedTeam = { id: string; sport: string; name: string };

export function BoardPreview({
  first,
  from,
  editing,
  teams,
  loadTeams,
  name,
  saving,
  error,
  onName,
  onRedo,
  onSave,
  onBack,
}: {
  first: SavedBoard["template"];
  /** Only a file can be looked at again; a design of ours or a saved board is redone from its layout. */
  from: "file" | "design" | "board";
  /** It's already saved: Save changes replaces it. */
  editing: boolean;
  teams: readonly SavedTeam[];
  loadTeams: (sport: string, awayId: string, homeId: string) => Promise<BoardTeams | null>;
  name: string;
  saving: boolean;
  error: string | null;
  onName: (name: string) => void;
  onRedo: (layout: BoardLayout, changes: BoardChange[]) => Promise<BoardAnswer>;
  /** Null: a saved board as it was, so only its name can have changed. */
  onSave: (layout: SavedBoard["template"] | null) => void;
  onBack: () => void;
}) {
  const [tries, setTries] = useState<Try[]>([{ layout: first, asked: [], notDone: [] }]);
  const [redos, setRedos] = useState(0);
  const [notes, setNotes] = useState<Note[]>([]);
  const [spot, setSpot] = useState<Spot | null>(null);
  const [text, setText] = useState("");
  /** Goes up when a box is clicked, so its note can be typed right away; a move leaves the button in hand. */
  const [clicks, setClicks] = useState(0);
  const [redoing, setRedoing] = useState(false);
  const [failed, setFailed] = useState<string | null>(null);
  const latest = useRef<string | null>(null);
  const writing = useRef<HTMLDivElement | null>(null);
  const noteId = useRef(0);
  const [wasNamed] = useState(name);
  const shown = tries[tries.length - 1];
  const { sport } = shown.layout;
  const layout = editable(shown.layout);
  const [picked, setPicked] = useState({ away: "", home: "" });
  const [filled, setFilled] = useState<{ pair: string; game: BoardGame | null } | null>(null);
  const pair = picked.away && picked.home ? `${picked.away}:${picked.home}` : null;
  const blank = useMemo(() => blankGame(sport), [sport]);
  // A pair still loading leaves the board as it was before: blank.
  const game = (pair && filled?.pair === pair && filled.game) || blank;
  const ownTeams = teams.filter((team) => team.sport === sport);
  const left = MAX_REDOS - redos;

  const span = from === "board" ? "this time" : `for this ${from}`;

  useEffect(() => {
    if (clicks) writing.current?.querySelector("textarea")?.focus();
  }, [clicks]);

  const typed = text.trim();
  const written = (): Note => ({ id: ++noteId.current, spot, text: typed });
  // A board read from a file took a minute to make; a design or a saved board is only worth asking about once it's changed.
  const unsaved = from === "file" || tries.length > 1 || notes.length > 0 || typed !== "" || (editing && name !== wasNamed);
  const question = editing ? LEAVE_CHANGES : LEAVE;
  useLeaveWarning(unsaved, question);
  const add = () => {
    if (!typed) return;
    const note = written();
    setNotes((all) => [...all, note]);
    setSpot(null);
    setText("");
  };

  const pickTeam = async (side: "away" | "home", id: string) => {
    const next = { ...picked, [side]: id };
    setPicked(next);
    // The boxes change with the teams, so one that was clicked isn't there anymore; what was typed about it is kept as its note.
    if (spot) {
      add();
      setSpot(null);
    }
    if (!next.away || !next.home) return;
    const asked = `${next.away}:${next.home}`;
    latest.current = asked;
    const got = await loadTeams(sport, next.away, next.home).catch(() => null);
    if (latest.current === asked) setFilled({ pair: asked, game: got && { id: asked, ...got } });
  };

  /** A change made right here, with the notes and the picked box following their boxes. */
  const now = (ops: readonly Op[]) => {
    if (!layout) return;
    const made = edit(layout, ops);
    if (made.refused.length) return;
    // A swap changes whose box each one is: what was picked or said about one team's would be about the other's.
    const swapped = ops.some((op) => op.do === "teams");
    const follow = (s: Spot): Spot | null => {
      if (swapped) return null;
      const box = s.box === null ? null : made.moved(s.box);
      return s.box !== null && box === null ? null : { ...s, box };
    };
    setTries((all) => [...all, { layout: made.layout, asked: [], notDone: [], before: notes }]);
    setNotes((all) => all.flatMap((note) => (note.spot ? (follow(note.spot) ? [{ ...note, spot: follow(note.spot) }] : []) : [note])));
    const still = spot && follow(spot);
    setSpot(still);
    if (!still) setText("");
    setFailed(null);
  };
  const undo = () => {
    setTries((all) => all.slice(0, -1));
    // Box numbers are the undone board's: a note from before the change goes back to its box, and one made since is kept in words.
    const before = new Map(shown.before?.map((note) => [note.id, note]));
    const inWords = (note: Note, about: string): Note => {
      const text = `${about}: ${note.text}`;
      return { ...note, spot: null, text: text.length > NOTE_MAX ? note.text : text };
    };
    setNotes((all) => all.map((note) => (note.spot ? (before.get(note.id) ?? inWords(note, note.spot.about)) : note)));
    setSpot(null);
    setText("");
    setFailed(null);
  };

  const redo = async () => {
    if (!layout) return;
    // A note still being typed counts.
    const all = typed ? [...notes, written()] : notes;
    setNotes(all);
    setSpot(null);
    setText("");
    setFailed(null);
    setRedoing(true);
    const answer = await onRedo(
      layout,
      all.map((note) => ({ box: note.spot?.box ?? null, about: note.spot?.asked ?? null, text: note.text })),
    );
    setRedoing(false);
    if (!answer.ok) {
      setFailed(answer.message);
      return;
    }
    setRedos((n) => n + 1);
    setTries((before) => [...before, { layout: answer.layout, asked: all.map((note) => note.text), notDone: answer.notDone }]);
    setNotes([]);
  };
  const numbers = new Map(notes.flatMap((note, i) => (note.spot ? [[spotKey(note.spot), i + 1] as const] : [])));
  const box = spot?.box ?? null;
  const ways = layout && box !== null ? steps(layout, box) : {};
  const sizes = (
    [
      ["Wider", 1.25],
      ["Narrower", 0.8],
    ] as const
  ).flatMap(([label, times]) => {
    const op: Op = { do: "size", box: box ?? 0, way: "wider", times };
    return layout && box !== null && !edit(layout, [op]).refused.length ? [{ label, op }] : [];
  });
  const taking: Op | null = spot?.spare ? { do: "unfill" } : box !== null ? { do: "remove", box, only: spot?.kinds ?? [] } : null;
  const removable = layout !== null && taking !== null && (taking.do === "remove" ? canRemove(layout, taking.box, taking.only) : true);
  const more = useMemo(() => {
    const now = editable(shown.layout);
    return now ? addableFor(now, game) : [];
  }, [shown.layout, game]);

  return (
    <>
      <div className="flex flex-wrap items-end justify-between gap-x-8 gap-y-2">
        <div>
          <h1 className="text-display font-light">{editing ? "Edit your board" : "Here's your board"}</h1>
          <p className="mt-1 text-slate">
            {game.id.startsWith("blank")
              ? "It's blank for now. Your games fill it in with your teams and their colors."
              : "Shown with your teams and their colors."}
          </p>
        </div>
        <form
          className="flex items-end gap-4"
          onSubmit={(event) => {
            event.preventDefault();
            if ((notes.length || typed) && !window.confirm(UNUSED)) return;
            onSave(editing && tries.length === 1 ? null : shown.layout);
          }}
        >
          <LineInput label="Name this board" value={name} maxLength={BOARD_NAME_MAX} className="w-[16rem]" onChange={(event) => onName(event.target.value)} />
          <Button type="submit" variant={notes.length || redoing ? "glass" : "primary"} className="shrink-0 px-8" disabled={saving || redoing || !name.trim()}>
            {editing ? "Save changes" : "Save board"}
          </Button>
          <Button variant="quiet" className="shrink-0" disabled={saving || redoing} onClick={() => (!unsaved || window.confirm(question)) && onBack()}>
            {editing ? "Cancel" : "Start over"}
          </Button>
        </form>
      </div>
      {error ? (
        <p role="alert" className="mt-2 text-danger">
          {error}
        </p>
      ) : null}
      <div className="mt-4 grid grid-cols-[minmax(0,1fr)_20rem] items-start gap-8">
        <BoardWithNotes
          key={`${tries.length}:${redos}:${game.id}`}
          layout={shown.layout}
          game={game}
          picked={spot && spotKey(spot)}
          numbers={numbers}
          onPick={
            redoing
              ? undefined
              : (next) => {
                  setSpot(next);
                  setClicks((n) => n + 1);
                }
          }
          faded={redoing}
        />
        <div>
          {redoing ? (
            <Working {...redoWait("You can undo it if you don't like it.")} />
          ) : (
            <>
              <div className="flex min-h-12 items-center justify-between gap-4">
                <h2 className="text-title font-medium">Something not right?</h2>
                {tries.length > 1 ? (
                  <Button variant="glass" className="shrink-0" onClick={undo}>
                    <Undo2 aria-hidden="true" className="mr-2 size-5" />
                    Undo
                  </Button>
                ) : null}
              </div>
              {spot && (box !== null || spot.spare) ? (
                <div role="group" aria-label={`Change ${spot.about}`} className="mt-3 border-t border-rule pt-3">
                  <h3 className="font-medium">{spot.about}</h3>
                  {spot.about.startsWith("Player:") ? <p className="text-slate">These buttons change the whole group of players.</p> : null}
                  <div className="mt-2 flex flex-wrap gap-2">
                    {MOVES.map(([way, label, Icon]) => {
                      const op = ways[way];
                      return op ? (
                        <Button key={way} variant="glass" onClick={() => now([op])}>
                          <Icon aria-hidden="true" className="mr-2 size-5" />
                          {label}
                        </Button>
                      ) : null;
                    })}
                    {sizes.map(({ label, op }) => (
                      <Button key={label} variant="glass" onClick={() => now([op])}>
                        {label}
                      </Button>
                    ))}
                    {removable && taking ? (
                      <Button variant="glass" onClick={() => now([taking])}>
                        Remove
                      </Button>
                    ) : null}
                  </div>
                </div>
              ) : null}
              {notes.length ? (
                <ol className="mt-4 border-t border-rule" aria-label="Your notes">
                  {notes.map((note, i) => (
                    <li key={`${i}-${note.text}`} className="flex items-start gap-3 border-b border-rule py-3">
                      <span className="grid size-7 shrink-0 place-items-center rounded-pill bg-azure leading-none font-medium text-on-azure">{i + 1}</span>
                      <p className="min-w-0 flex-1 break-words">
                        <span className="block text-slate">{note.spot?.about ?? "The whole board"}</span>
                        {note.text}
                      </p>
                      <button
                        type="button"
                        aria-label={`Remove note ${i + 1}`}
                        className="-my-2 -mr-2 grid size-12 shrink-0 place-items-center rounded-pill text-slate hover:bg-ink/[0.07] hover:text-ink"
                        onClick={() => setNotes((all) => all.filter((_, n) => n !== i))}
                      >
                        <X aria-hidden="true" className="size-5" />
                      </button>
                    </li>
                  ))}
                </ol>
              ) : spot ? null : (
                <>
                  <p className="mt-1 text-slate">
                    {shown.asked.length
                      ? "This is the board with your changes."
                      : left > 0
                        ? "Click any box on the board to move it, take it off or say what to change. Or just write it here."
                        : "This is the board you started with."}
                  </p>
                  {shown.asked.length ? (
                    <ul className="mt-2 list-disc pl-5 text-slate">
                      {shown.asked.map((line, i) => (
                        <li key={i}>{line}</li>
                      ))}
                    </ul>
                  ) : null}
                  {shown.notDone.length ? (
                    <div className="mt-4">
                      <h3 className="font-medium">What didn&apos;t change</h3>
                      <ul className="mt-1 list-disc pl-5">
                        {shown.notDone.map((line, i) => (
                          <li key={i}>{line}</li>
                        ))}
                      </ul>
                    </div>
                  ) : null}
                </>
              )}
              {failed ? (
                <p role="alert" className="mt-4 text-danger">
                  {failed}
                </p>
              ) : null}
              {notes.length && left > 0 ? (
                <div className="mt-4">
                  <Button className="min-h-14 w-full text-lead" disabled={saving} onClick={() => void redo()}>
                    Redo my board
                  </Button>
                  {left <= 3 ? <p className="mt-2 text-slate">{left === 1 ? `This is the last redo ${span}.` : `${left} redos left ${span}.`}</p> : null}
                </div>
              ) : null}
              {left > 0 && notes.length < NOTES_MAX ? (
                <div ref={writing} className="mt-4">
                  <LineArea
                    label={spot?.about ?? (notes.length ? "Anything else?" : "The whole board")}
                    hint={spot?.about.startsWith("Player:") ? "Every player's box changes the same way." : undefined}
                    placeholder={spot ? "What should change here?" : "Three across, fewer stats…"}
                    rows={1}
                    className="[&_textarea]:min-h-0"
                    maxLength={NOTE_MAX}
                    value={text}
                    onChange={(event) => setText(event.target.value)}
                    onKeyDown={(event) => {
                      if (event.key !== "Enter" || event.nativeEvent.isComposing) return;
                      event.preventDefault();
                      add();
                    }}
                  />
                  <div className="mt-2 flex gap-2">
                    <Button variant="glass" disabled={!typed} onClick={add}>
                      Add note
                    </Button>
                    {spot ? (
                      <Button
                        variant="quiet"
                        onClick={() => {
                          setSpot(null);
                          setText("");
                        }}
                      >
                        Cancel
                      </Button>
                    ) : null}
                  </div>
                </div>
              ) : null}
              {left < 1 ? <p className="mt-4">{`That was the last redo ${span}. You can still move boxes and take them off yourself.`}</p> : null}
              {layout ? (
                <section className="mt-8 border-t border-rule pt-5" aria-labelledby="quick-changes">
                  <h2 id="quick-changes" className="text-title font-medium">
                    Quick changes
                  </h2>
                  <div className="mt-2 flex flex-wrap items-end gap-3">
                    <Button variant="glass" onClick={() => now([{ do: "teams", how: "swap" }])}>
                      {sport === "football" ? "Swap offense and defense" : "Swap the teams"}
                    </Button>
                    {more.length ? (
                      <LineSelect
                        label="Add a box"
                        value=""
                        className="min-w-[12rem] flex-1"
                        options={[{ value: "", label: "Choose one" }, ...more.map((what) => ({ value: what, label: ADD_NAMES[what] }))]}
                        onChange={(event) => {
                          if (event.target.value) now(adding(layout, event.target.value as Add));
                        }}
                      />
                    ) : null}
                  </div>
                </section>
              ) : null}
              <section className="mt-8 border-t border-rule pt-5" aria-labelledby="with-teams">
                <h2 id="with-teams" className="text-title font-medium">
                  See it with your teams
                </h2>
                {ownTeams.length < 2 ? (
                  <p className="mt-1 text-slate">{`Once you have two ${(sportLabel(sport) ?? "").toLowerCase()} teams saved, you can see them on it here.`}</p>
                ) : (
                  <div className="mt-2 grid gap-3">
                    {(["away", "home"] as const).map((side) => (
                      <LineSelect
                        key={side}
                        label={side === "away" ? "Away team" : "Home team"}
                        value={picked[side]}
                        options={[
                          { value: "", label: "Blank" },
                          ...ownTeams
                            .filter((team) => team.id !== picked[side === "away" ? "home" : "away"])
                            .map((team) => ({ value: team.id, label: team.name })),
                        ]}
                        onChange={(event) => void pickTeam(side, event.target.value)}
                      />
                    ))}
                    {pair && filled?.pair === pair && !filled.game ? (
                      <p role="alert" className="text-danger">
                        Those teams didn&apos;t load. Pick one again in a moment.
                      </p>
                    ) : !pair && (picked.away || picked.home) ? (
                      <p className="text-slate">Pick the other team to fill in the board.</p>
                    ) : null}
                  </div>
                )}
              </section>
            </>
          )}
        </div>
      </div>
    </>
  );
}
