"use client";

import { cn } from "@/lib/utils";
import { Trash2 } from "lucide-react";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { Button } from "@/components/ds/Button";
import { EditableCell, UndoRedo } from "@/components/ds/Cells";
import { LineInput } from "@/components/ds/LineInput";
import { IconButton } from "@/components/ds/Rows";
import { WorthALook } from "@/components/ds/WorthALook";
import {
  EMPTY_HISTORY,
  PRONUNCIATION_EXAMPLE,
  PRONUNCIATION_HINT,
  applyStep,
  before,
  cleanPlayerEdit,
  heightWeight,
  inverse,
  playerName,
  record,
  redoStep,
  sharedNumbers,
  undoStep,
  type History,
  type PlayerPatch,
  type PlayerRow,
  type Step,
} from "@/lib/players";

// =============================================================================
// The team page's player grid (SPEC, "Individual Team Section"; Jed, Dec 1):
// #, name (position beside it, pronunciation under it), year, ht/wt, stats,
// storylines and Delete. Nothing in it is cut off: a long line wraps and its
// row grows (Jed, Dec 30). A click edits a cell in place; undo and redo above
// it cover edits and deletes. Each change is saved as it's made. One that
// doesn't save says why where it was made: an edit keeps what was typed, and a
// delete puts the player back. Notes about the players (shared
// numbers, and what the last upload found) sit quietly above the grid.
// =============================================================================

type Result = { ok: true } | { ok: false; message: string };

export type PlayerActions = {
  update: (id: string, patch: PlayerPatch) => Promise<Result>;
  /** Adds a player; `id` puts a deleted one back as it was (undo). */
  add: (player: Omit<PlayerRow, "id">, id?: string) => Promise<{ ok: true; player: PlayerRow } | { ok: false; message: string }>;
  remove: (id: string) => Promise<Result>;
};

const NOT_SAVED = "That didn't save. Try again in a moment.";
const lines = (text: string) => text.split("\n");

/** "Two players wear #7." */
function sharedNote(players: PlayerRow[], jersey: string): string {
  const count = players.filter((player) => player.jersey === jersey).length;
  return `${count === 2 ? "Two" : count} players wear #${jersey}.`;
}

export function PlayersGrid({
  players: initial,
  actions,
  notes = [],
  onCount,
}: {
  players: PlayerRow[];
  actions: PlayerActions;
  notes?: string[];
  /** How many players there are now, after each change. */
  onCount?: (count: number) => void;
}) {
  const [players, setPlayers] = useState(initial);
  const [history, setHistoryState] = useState<History>(EMPTY_HISTORY);
  const [pending, setPending] = useState(0);
  /** Why the last change didn't save: in the player's row for a delete, by the arrows for an undo or redo. */
  const [problem, setProblem] = useState<{ id: string | null; message: string } | null>(null);
  const [adding, setAdding] = useState(false);
  // The latest players and history, for changes that run after earlier ones finish.
  const playersRef = useRef(initial);
  const historyRef = useRef<History>(EMPTY_HISTORY);
  const queue = useRef<Promise<void>>(Promise.resolve());
  useEffect(() => onCount?.(players.length), [players.length, onCount]);

  const show = (step: Step) => {
    playersRef.current = applyStep(playersRef.current, step);
    setPlayers(playersRef.current);
  };
  const setHistory = (next: History) => {
    historyRef.current = next;
    setHistoryState(next);
  };

  /**
   * Changes run one after another, in the order they were made: a quick undo
   * waits for the save before it instead of being lost (each reads the
   * players and history as they are when its turn comes).
   */
  function enqueue(fn: () => Promise<void>): Promise<void> {
    setPending((n) => n + 1);
    const run = queue.current
      .then(fn)
      .catch(() => setProblem({ id: null, message: NOT_SAVED }))
      .finally(() => setPending((n) => n - 1));
    queue.current = run;
    return run;
  }

  /** Saves one step: shown at once, put back if the save fails, with why. */
  async function commit(step: Step): Promise<string | null> {
    setProblem(null);
    show(step);
    const result =
      step.kind === "edit"
        ? await actions.update(step.id, step.after)
        : step.kind === "delete"
          ? await actions.remove(step.player.id)
          : await actions.add(step.player, step.player.id);
    if (!result.ok) {
      show(inverse(step));
      return result.message;
    }
    return null;
  }

  /** Why it can't be saved: at once for what was typed, or once the save fails. */
  function edit(id: string, typed: PlayerPatch): string | Promise<string | null> {
    const clean = cleanPlayerEdit(typed);
    if (!clean.ok) return clean.message;
    let why: string | null = NOT_SAVED;
    return enqueue(async () => {
      const player = playersRef.current.find((p) => p.id === id);
      if (!player) return;
      const step: Step = { kind: "edit", id, before: before(player, clean.patch), after: clean.patch };
      why = await commit(step);
      if (why === null) setHistory(record(historyRef.current, step));
    }).then(() => why);
  }

  const remove = (id: string) =>
    enqueue(async () => {
      const index = playersRef.current.findIndex((p) => p.id === id);
      if (index < 0) return;
      const step: Step = { kind: "delete", player: playersRef.current[index], index };
      const why = await commit(step);
      if (why === null) setHistory(record(historyRef.current, step));
      else setProblem({ id, message: why });
    });

  const undo = () =>
    enqueue(async () => {
      const undone = undoStep(historyRef.current);
      if (!undone) return;
      const why = await commit(inverse(undone.step));
      if (why === null) setHistory(undone.history);
      else setProblem({ id: null, message: why });
    });

  const redo = () =>
    enqueue(async () => {
      const redone = redoStep(historyRef.current);
      if (!redone) return;
      const why = await commit(redone.step);
      if (why === null) setHistory(redone.history);
      else setProblem({ id: null, message: why });
    });

  const undoRef = useRef(undo);
  const redoRef = useRef(redo);
  useEffect(() => {
    undoRef.current = undo;
    redoRef.current = redo;
  });

  /** Why the player wasn't added, or null once they are. */
  async function addPlayer(fields: { jersey: string; first: string; last: string }): Promise<string | null> {
    const clean = cleanPlayerEdit(fields);
    if (!clean.ok) return clean.message;
    let why: string | null = NOT_SAVED;
    await enqueue(async () => {
      const result = await actions.add({
        jersey: clean.patch.jersey ?? null,
        first: clean.patch.first ?? null,
        last: clean.patch.last!,
        position: null,
        grade: null,
        height: null,
        weight: null,
        pronunciation: null,
        stats: [],
        storylines: [],
      });
      if (!result.ok) {
        why = result.message;
        return;
      }
      const step: Step = { kind: "add", player: result.player, index: playersRef.current.length };
      show(step);
      setHistory(record(historyRef.current, step));
      why = null;
    });
    return why;
  }

  // Cmd/Ctrl+Z and Cmd/Ctrl+Shift+Z, unless a field is being typed in (it has its own undo).
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (!(event.metaKey || event.ctrlKey) || event.key.toLowerCase() !== "z") return;
      const target = event.target as HTMLElement | null;
      if (target?.closest("input, textarea, [contenteditable]")) return;
      event.preventDefault();
      if (event.shiftKey) void redoRef.current();
      else void undoRef.current();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const allNotes = [...sharedNumbers(players).map((jersey) => sharedNote(players, jersey)), ...notes];

  return (
    // aria-busy while changes are still saving.
    <section aria-label="Players" aria-busy={pending > 0 || undefined}>
      <div className="flex flex-wrap items-end justify-between gap-4">
        {allNotes.length > 0 ? <WorthALook notes={allNotes} className="gap-1" /> : <span />}
        <div className="ml-auto">
          <UndoRedo onUndo={() => void undo()} onRedo={() => void redo()} canUndo={history.done.length > 0} canRedo={history.undone.length > 0} />
        </div>
      </div>
      {problem && problem.id === null ? (
        <p role="alert" className="mt-3 text-danger">
          {problem.message}
        </p>
      ) : null}

      {/* On a phone each player is a block: the number, name and Delete across, the rest under the name (Jed, Dec 30: nothing cut off). */}
      <table className="mt-4 w-full table-fixed border-collapse text-left max-md:block">
        <caption className="sr-only">The team&rsquo;s players. Choose any cell to edit it.</caption>
        <thead className="max-md:sr-only">
          <tr className="border-b border-edge text-slate">
            <th scope="col" className="w-[3rem] py-3 font-normal">
              #
            </th>
            <th scope="col" className="w-[13rem] py-3 font-normal">
              Name
            </th>
            <th scope="col" className="w-[3.75rem] py-3 font-normal">
              Year
            </th>
            <th scope="col" className="w-[5.5rem] py-3 font-normal">
              Ht/Wt
            </th>
            <th scope="col" className="py-3 font-normal">
              Stats
            </th>
            <th scope="col" className="py-3 font-normal">
              Storylines
            </th>
            <th scope="col" className="w-[3.5rem] py-3">
              <span className="sr-only">Delete</span>
            </th>
          </tr>
        </thead>
        <tbody className="max-md:block">
          {players.map((player) => (
            <PlayerLine
              key={player.id}
              player={player}
              problem={problem?.id === player.id ? problem.message : null}
              onEdit={(patch) => edit(player.id, patch)}
              onDelete={() => void remove(player.id)}
            />
          ))}
        </tbody>
      </table>

      {adding ? (
        <AddPlayer onAdd={addPlayer} onDone={() => setAdding(false)} />
      ) : (
        <Button variant="quiet" className="mt-3 -ml-3" onClick={() => setAdding(true)}>
          Add player
        </Button>
      )}
    </section>
  );
}

type OnEdit = (patch: PlayerPatch) => string | Promise<string | null>;

const empty = <span className="text-slate">–</span>;

/** One player: each stat and storyline on a line of its own, all of it readable without a click (Jed, Dec 30). A click edits. */
function PlayerLine({ player, problem, onEdit, onDelete }: { player: PlayerRow; problem: string | null; onEdit: OnEdit; onDelete: () => void }) {
  const name = playerName(player);
  const cell = "min-w-0 py-0.5 pr-3 align-top";
  const under = "max-md:col-span-3 max-md:col-start-2";
  return (
    <tr className="border-b border-rule max-md:grid max-md:grid-cols-[2.75rem_auto_minmax(0,1fr)_3rem] max-md:py-2">
      <td className={cell}>
        <EditableCell
          label={`${name}'s number`}
          fields={[{ key: "jersey", label: "Number", value: player.jersey ?? "" }]}
          onSave={(v) => onEdit({ jersey: v.jersey })}
        >
          <span className="tabular-nums">{player.jersey ?? "–"}</span>
        </EditableCell>
      </td>
      <td className={cn(cell, "max-md:col-span-2")}>
        <EditableCell
          label={`${name}'s name and position`}
          fields={[
            { key: "first", label: "First name", value: player.first ?? "" },
            { key: "last", label: "Last name", value: player.last },
            { key: "position", label: "Position", value: player.position ?? "" },
          ]}
          onSave={(v) => onEdit({ first: v.first, last: v.last, position: v.position })}
        >
          {name}
          {player.position ? <span className="ml-2 text-slate">{player.position}</span> : null}
        </EditableCell>
        <Pronunciation player={player} onSave={(pronunciation) => onEdit({ pronunciation })} />
        {problem ? (
          <p role="alert" className="pb-2 text-danger">
            {problem}
          </p>
        ) : null}
      </td>
      <td className={cn(cell, "max-md:col-start-2")}>
        <EditableCell label={`${name}'s year`} fields={[{ key: "grade", label: "Year", value: player.grade ?? "" }]} onSave={(v) => onEdit({ grade: v.grade })}>
          {player.grade ?? empty}
        </EditableCell>
      </td>
      <td className={cn(cell, "max-md:col-span-2")}>
        <EditableCell
          label={`${name}'s height and weight`}
          fields={[
            { key: "height", label: "Height", value: player.height ?? "", placeholder: "6'1\"" },
            { key: "weight", label: "Weight", value: player.weight ?? "", placeholder: "185" },
          ]}
          onSave={(v) => onEdit({ height: v.height, weight: v.weight })}
        >
          {heightWeight(player) || empty}
        </EditableCell>
      </td>
      <td className={cn(cell, under)}>
        <EditableCell
          label={`${name}'s stats`}
          fields={[{ key: "stats", label: "Stats, one line each", value: player.stats.join("\n"), multiline: true }]}
          onSave={(v) => onEdit({ stats: lines(v.stats) })}
        >
          <ListText lines={player.stats} none="Add stats" />
        </EditableCell>
      </td>
      <td className={cn(cell, under)}>
        <EditableCell
          label={`${name}'s storylines`}
          fields={[{ key: "storylines", label: "Storylines, one line each", value: player.storylines.join("\n"), multiline: true }]}
          onSave={(v) => onEdit({ storylines: lines(v.storylines) })}
        >
          <ListText lines={player.storylines} none="Add a storyline" />
        </EditableCell>
      </td>
      <td className="py-0.5 text-right align-top max-md:col-start-4 max-md:row-start-1">
        <IconButton icon={Trash2} label={`Delete ${name}`} tone="danger" onClick={onDelete} />
      </td>
    </tr>
  );
}

/** Every entry, a line each. */
function ListText({ lines: entries, none }: { lines: string[]; none: string }) {
  if (entries.length === 0) return <span className="text-slate">{none}</span>;
  return entries.map((entry, i) => (
    <span key={i} className="block">
      {entry}
    </span>
  ));
}

/** "Add pronunciation" in one tap for a player without one (Jed, Dec 1); the saved one reads under the name. */
function Pronunciation({ player, onSave }: { player: PlayerRow; onSave: (value: string) => string | Promise<string | null> }) {
  const [open, setOpen] = useState(false);
  if (!player.pronunciation && !open) {
    return (
      <Button variant="quiet" className="-mt-2 -ml-3 whitespace-nowrap" onClick={() => setOpen(true)}>
        Add pronunciation
      </Button>
    );
  }
  return (
    <EditableCell
      label={`how to say ${playerName(player)}`}
      fields={[
        {
          key: "pronunciation",
          label: `How to say ${playerName(player)}`,
          value: player.pronunciation ?? "",
          placeholder: PRONUNCIATION_EXAMPLE,
          hint: PRONUNCIATION_HINT,
        },
      ]}
      startEditing={open && !player.pronunciation}
      onClose={() => setOpen(false)}
      onSave={(v) => onSave(v.pronunciation)}
      className={player.pronunciation && !open ? "-mt-3 min-h-10 pt-1" : undefined}
    >
      <span className="text-slate">{player.pronunciation}</span>
    </EditableCell>
  );
}

/** The Add player line: a number and a name, then the row is like any other. */
function AddPlayer({ onAdd, onDone }: { onAdd: (fields: { jersey: string; first: string; last: string }) => Promise<string | null>; onDone: () => void }) {
  const [fields, setFields] = useState({ jersey: "", first: "", last: "" });
  const [saving, setSaving] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const form = useRef<HTMLFormElement>(null);
  const named = fields.first.trim() !== "" || fields.last.trim() !== "";
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!named || saving) return;
    setSaving(true);
    const why = await onAdd(fields);
    setSaving(false);
    setProblem(why);
    if (why !== null) return;
    setFields({ jersey: "", first: "", last: "" });
    // Ready for the next one.
    form.current?.querySelector("input")?.focus();
  }
  return (
    <form ref={form} onSubmit={submit} className="mt-4 flex flex-wrap items-end gap-6" aria-label="Add a player">
      <LineInput label="#" value={fields.jersey} onChange={(e) => setFields({ ...fields, jersey: e.target.value })} className="w-20" autoFocus />
      <LineInput label="First name" value={fields.first} onChange={(e) => setFields({ ...fields, first: e.target.value })} className="w-48" />
      <LineInput label="Last name" value={fields.last} onChange={(e) => setFields({ ...fields, last: e.target.value })} className="w-48" />
      <Button type="submit" variant="glass" working={saving} disabled={!named}>
        Add
      </Button>
      <Button variant="quiet" onClick={onDone}>
        Done
      </Button>
      {problem ? (
        <p role="alert" className="w-full text-danger">
          {problem}
        </p>
      ) : null}
    </form>
  );
}
