"use client";

import { X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ds/Button";
import { LineArea, LineInput } from "@/components/ds/LineInput";
import { LineTabs } from "@/components/ds/Tabs";
import { Working } from "@/components/ds/Working";
import { BOARD_NAME_MAX } from "@/lib/live/template";
import type { BoardFacts } from "@/lib/yourBoard/compose";
import type { BoardLayout } from "@/lib/yourBoard/layout";
import { BoardWithNotes, type Spot } from "./BoardWithNotes";
import { sampleGame } from "./BoardsList";
import type { BoardAnswer, BoardChange } from "./readBoard";

// The board as it was read, and how to put it right (Jed, Dec 28: "Give
// feedback for regeneration. They can select any box and comment or just give
// general stuff"): notes on boxes or on the whole board, then a redo. Every
// try is kept, so a worse one can be left behind.

/** Each redo is another paid read. */
export const MAX_REDOS = 5;
const NOTE_MAX = 300;
const NOTES_MAX = 20;
const TRIES = ["First try", "Second try", "Third try", "Fourth try", "Fifth try", "Sixth try"] as const;

type Note = { spot: Spot | null; text: string };
/** One drawing of the board, with what was asked for and what couldn't be done. */
export type Try = { facts: BoardFacts; layout: BoardLayout; asked: string[]; notDone: string[] };

export function BoardPreview({
  tries,
  fromFile,
  name,
  saving,
  error,
  onName,
  onRedo,
  onTry,
  onSave,
  onBack,
}: {
  tries: readonly Try[];
  /** False for a design of ours, which has no file to look at again. */
  fromFile: boolean;
  name: string;
  saving: boolean;
  error: string | null;
  onName: (name: string) => void;
  onRedo: (facts: BoardFacts, changes: BoardChange[]) => Promise<BoardAnswer>;
  onTry: (next: Try) => void;
  onSave: (layout: BoardLayout) => void;
  onBack: () => void;
}) {
  const [at, setAt] = useState(tries.length - 1);
  const [notes, setNotes] = useState<Note[]>([]);
  const [spot, setSpot] = useState<Spot | null>(null);
  const [text, setText] = useState("");
  const [redoing, setRedoing] = useState(false);
  const [failed, setFailed] = useState<string | null>(null);
  const writing = useRef<HTMLDivElement | null>(null);
  const shown = tries[at];
  const game = sampleGame(shown.layout.sport);
  const left = MAX_REDOS - (tries.length - 1);
  const thing = fromFile ? "file" : "design";

  useEffect(() => {
    if (spot) writing.current?.querySelector("textarea")?.focus();
  }, [spot]);

  const typed = text.trim();
  const add = () => {
    if (!typed) return;
    setNotes((all) => [...all, { spot, text: typed }]);
    setSpot(null);
    setText("");
  };
  const redo = async () => {
    // A note still being typed counts.
    const all = typed ? [...notes, { spot, text: typed }] : notes;
    setNotes(all);
    setSpot(null);
    setText("");
    setFailed(null);
    setRedoing(true);
    const answer = await onRedo(
      shown.facts,
      all.map((note) => ({ about: note.spot?.asked ?? null, text: note.text })),
    );
    setRedoing(false);
    if (!answer.ok) {
      setFailed(answer.message);
      return;
    }
    onTry({ facts: answer.facts, layout: answer.layout, asked: all.map((note) => note.text), notDone: answer.notDone });
    setAt(tries.length);
    setNotes([]);
  };
  const numbers = new Map(notes.flatMap((note, i) => (note.spot ? [[note.spot.id, i + 1] as const] : [])));

  return (
    <>
      <div className="flex flex-wrap items-end justify-between gap-x-8 gap-y-2">
        <div>
          <h1 className="text-display font-light">Here&apos;s your board</h1>
          <p className="mt-1 text-slate">Shown with made-up teams. Your games use your teams and their colors.</p>
        </div>
        <form
          className="flex items-end gap-4"
          onSubmit={(event) => {
            event.preventDefault();
            onSave(shown.layout);
          }}
        >
          <LineInput label="Name this board" value={name} maxLength={BOARD_NAME_MAX} className="w-[16rem]" onChange={(event) => onName(event.target.value)} />
          <Button type="submit" variant={notes.length || redoing ? "glass" : "primary"} className="shrink-0 px-8" disabled={saving || redoing || !name.trim()}>
            Save board
          </Button>
          <Button variant="quiet" className="shrink-0" disabled={saving || redoing} onClick={onBack}>
            Start over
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
          key={at}
          layout={shown.layout}
          game={game}
          picked={spot?.id ?? null}
          numbers={numbers}
          onPick={redoing || left < 1 ? undefined : setSpot}
          faded={redoing}
        />
        <div>
          {tries.length > 1 && !redoing ? (
            <div className="mb-3">
              <LineTabs
                label="Versions of your board"
                options={tries.map((_, i) => TRIES[i])}
                value={TRIES[at]}
                onChange={(picked) => {
                  setAt(TRIES.indexOf(picked));
                  setNotes([]);
                  setSpot(null);
                  setFailed(null);
                }}
              />
            </div>
          ) : null}
          {redoing ? (
            <Working label="Redoing your board" hint={`It takes about a minute. ${tries.length > 1 ? "Your other tries are" : "Your first try is"} kept.`} />
          ) : (
            <>
              <h2 className="text-title font-medium">Something not right?</h2>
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
              ) : (
                <>
                  <p className="mt-1 text-slate">
                    {shown.asked.length
                      ? "This is the board with your changes."
                      : left > 0
                        ? "Click any box on the board and say what to change, or just write it here."
                        : "This is the board as it was first read."}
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
                  <p className="mt-2 text-slate">{left === 1 ? `This is the last redo for this ${thing}.` : `${left} redos left for this ${thing}.`}</p>
                </div>
              ) : null}
              {left > 0 && notes.length < NOTES_MAX ? (
                <div ref={writing} className="mt-4">
                  <LineArea
                    label={spot?.about ?? (notes.length ? "Anything else?" : "The whole board")}
                    hint={spot?.about.startsWith("Player:") ? "Every player's box changes the same way." : undefined}
                    placeholder={spot ? "What should change here?" : "Three across, fewer stats…"}
                    className="[&_textarea]:min-h-20"
                    maxLength={NOTE_MAX}
                    value={text}
                    onChange={(event) => setText(event.target.value)}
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
              {left < 1 ? <p className="mt-4">{`That was the last redo for this ${thing}. Save the try you like best, or start over.`}</p> : null}
            </>
          )}
        </div>
      </div>
    </>
  );
}
