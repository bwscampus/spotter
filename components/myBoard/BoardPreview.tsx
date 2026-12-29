"use client";

import { X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ds/Button";
import { LineArea, LineInput, LineSelect } from "@/components/ds/LineInput";
import { LineTabs } from "@/components/ds/Tabs";
import { Working } from "@/components/ds/Working";
import { BOARD_NAME_MAX, type SavedBoard } from "@/lib/live/template";
import { blankGame, type BoardGame } from "@/lib/practice/blankGame";
import { sportLabel } from "@/lib/rosters/types";
import type { BoardTeams } from "@/lib/server/repo/live";
import { redoing as redoWait } from "@/lib/waiting";
import type { BoardFacts } from "@/lib/yourBoard/compose";
import { BoardWithNotes, type Spot } from "./BoardWithNotes";
import type { BoardAnswer, BoardChange } from "./readBoard";

// The board as it was read, and how to put it right (Jed, Dec 28: "Give
// feedback for regeneration. They can select any box and comment or just give
// general stuff"): notes on boxes or on the whole board, then a redo. Every
// try is kept, so a worse one can be left behind. It's drawn blank until two
// saved teams are picked (Jed, Dec 29). A saved board opens here again to edit.

/** Each redo is another paid read. */
export const MAX_REDOS = 5;
const NOTE_MAX = 300;
const NOTES_MAX = 20;
const TRIES = ["First try", "Second try", "Third try", "Fourth try", "Fifth try", "Sixth try"] as const;

type Note = { spot: Spot | null; text: string };
/** One drawing of the board, with what was asked for and what couldn't be done. */
export type Try = { facts: BoardFacts; layout: SavedBoard["template"]; asked: string[]; notDone: string[] };

/** One of the account's teams, to see the board with. */
export type SavedTeam = { id: string; sport: string; name: string };

export function BoardPreview({
  tries,
  from,
  editing,
  teams,
  loadTeams,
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
  onRedo: (facts: BoardFacts, changes: BoardChange[]) => Promise<BoardAnswer>;
  onTry: (next: Try) => void;
  /** Null facts: a saved board as it was, so only its name can have changed. */
  onSave: (facts: BoardFacts | null) => void;
  onBack: () => void;
}) {
  const [at, setAt] = useState(tries.length - 1);
  const [notes, setNotes] = useState<Note[]>([]);
  const [spot, setSpot] = useState<Spot | null>(null);
  const [text, setText] = useState("");
  const [redoing, setRedoing] = useState(false);
  const [failed, setFailed] = useState<string | null>(null);
  const latest = useRef<string | null>(null);
  const writing = useRef<HTMLDivElement | null>(null);
  const shown = tries[at];
  const { sport } = shown.layout;
  const [picked, setPicked] = useState({ away: "", home: "" });
  const [filled, setFilled] = useState<{ pair: string; game: BoardGame | null } | null>(null);
  const pair = picked.away && picked.home ? `${picked.away}:${picked.home}` : null;
  // A pair still loading leaves the board as it was before: blank.
  const game = (pair && filled?.pair === pair && filled.game) || blankGame(sport);
  const ownTeams = teams.filter((team) => team.sport === sport);
  const left = MAX_REDOS - (tries.length - 1);

  const span = from === "board" ? "this time" : `for this ${from}`;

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
            onSave(editing && at === 0 ? null : shown.facts);
          }}
        >
          <LineInput label="Name this board" value={name} maxLength={BOARD_NAME_MAX} className="w-[16rem]" onChange={(event) => onName(event.target.value)} />
          <Button type="submit" variant={notes.length || redoing ? "glass" : "primary"} className="shrink-0 px-8" disabled={saving || redoing || !name.trim()}>
            {editing ? "Save changes" : "Save board"}
          </Button>
          <Button variant="quiet" className="shrink-0" disabled={saving || redoing} onClick={onBack}>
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
          key={`${at}:${game.id}`}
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
            <Working {...redoWait(tries.length > 1 ? "Your other tries are kept." : editing ? "Your saved board is kept." : "Your first try is kept.")} />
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
                  <p className="mt-2 text-slate">{left === 1 ? `This is the last redo ${span}.` : `${left} redos left ${span}.`}</p>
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
              {left < 1 ? <p className="mt-4">{`That was the last redo ${span}. Save the try you like best${editing ? "." : ", or start over."}`}</p> : null}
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
