"use client";

import { Trash2, TriangleAlert } from "lucide-react";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { Button } from "@/components/ds/Button";
import { EditableCell, UndoRedo } from "@/components/ds/Cells";
import { LineInput } from "@/components/ds/LineInput";
import { IconButton } from "@/components/ds/Rows";
import {
  EMPTY_HISTORY,
  PRONUNCIATION_EXAMPLE,
  PRONUNCIATION_HINT,
  applyStep,
  before,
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
// #, name (position and pronunciation under it), year, ht/wt, stats,
// storylines and Delete. A click edits a cell in place; undo and redo above
// it cover edits and deletes. Each change is saved as it's made, and put back
// with a line saying so if it doesn't save. Notes about the players (shared
// numbers, and what the last upload found) sit quietly above the grid.
// =============================================================================

type Result = { ok: true } | { ok: false; message: string };

export type PlayerActions = {
  update: (id: string, patch: PlayerPatch) => Promise<Result>;
  /** Adds a player; `id` puts a deleted one back as it was (undo). */
  add: (player: Omit<PlayerRow, "id">, id?: string) => Promise<{ ok: true; player: PlayerRow } | { ok: false; message: string }>;
  remove: (id: string) => Promise<Result>;
};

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
  const [problem, setProblem] = useState<string | null>(null);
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
      .catch(() => setProblem("That didn't save. Try again in a moment."))
      .finally(() => setPending((n) => n - 1));
    queue.current = run;
    return run;
  }

  /** Saves one step: shown at once, put back if the save fails. */
  async function commit(step: Step): Promise<boolean> {
    show(step);
    const result =
      step.kind === "edit"
        ? await actions.update(step.id, step.after)
        : step.kind === "delete"
          ? await actions.remove(step.player.id)
          : await actions.add(step.player, step.player.id);
    if (!result.ok) {
      show(inverse(step));
      setProblem(result.message);
      return false;
    }
    setProblem(null);
    return true;
  }

  const edit = (id: string, patch: PlayerPatch) =>
    enqueue(async () => {
      const player = playersRef.current.find((p) => p.id === id);
      if (!player) return;
      const step: Step = { kind: "edit", id, before: before(player, patch), after: patch };
      if (await commit(step)) setHistory(record(historyRef.current, step));
    });

  const remove = (id: string) =>
    enqueue(async () => {
      const index = playersRef.current.findIndex((p) => p.id === id);
      if (index < 0) return;
      const step: Step = { kind: "delete", player: playersRef.current[index], index };
      if (await commit(step)) setHistory(record(historyRef.current, step));
    });

  const undo = () =>
    enqueue(async () => {
      const undone = undoStep(historyRef.current);
      if (undone && (await commit(inverse(undone.step)))) setHistory(undone.history);
    });

  const redo = () =>
    enqueue(async () => {
      const redone = redoStep(historyRef.current);
      if (redone && (await commit(redone.step))) setHistory(redone.history);
    });

  const undoRef = useRef(undo);
  const redoRef = useRef(redo);
  useEffect(() => {
    undoRef.current = undo;
    redoRef.current = redo;
  });

  async function addPlayer(fields: { jersey: string; first: string; last: string }): Promise<boolean> {
    let added = false;
    await enqueue(async () => {
      const result = await actions.add({
        jersey: fields.jersey || null,
        first: fields.first || null,
        last: fields.last,
        position: null,
        grade: null,
        height: null,
        weight: null,
        pronunciation: null,
        stats: [],
        storylines: [],
      });
      if (!result.ok) {
        setProblem(result.message);
        return;
      }
      const step: Step = { kind: "add", player: result.player, index: playersRef.current.length };
      show(step);
      setHistory(record(historyRef.current, step));
      setProblem(null);
      added = true;
    });
    return added;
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
        {allNotes.length > 0 ? (
          <ul aria-label="Worth a look" className="flex flex-col gap-1">
            {allNotes.map((note) => (
              <li key={note} className="flex items-start gap-2 text-slate">
                <TriangleAlert aria-hidden="true" className="mt-1 size-5 shrink-0 text-warning" />
                {note}
              </li>
            ))}
          </ul>
        ) : (
          <span />
        )}
        <div className="ml-auto">
          <UndoRedo onUndo={() => void undo()} onRedo={() => void redo()} canUndo={history.done.length > 0} canRedo={history.undone.length > 0} />
        </div>
      </div>
      {problem ? (
        <p role="alert" className="mt-3 text-danger">
          {problem}
        </p>
      ) : null}

      <table className="mt-4 w-full table-fixed border-collapse text-left">
        <caption className="sr-only">The team&rsquo;s players. Choose any cell to edit it.</caption>
        <thead>
          <tr className="border-b border-edge text-slate">
            <th scope="col" className="w-[3.5rem] py-3 font-normal">
              #
            </th>
            <th scope="col" className="w-[13.5rem] py-3 font-normal">
              Name
            </th>
            <th scope="col" className="w-[11.5rem] py-3 font-normal">
              Pronunciation
            </th>
            <th scope="col" className="w-[4.5rem] py-3 font-normal">
              Year
            </th>
            <th scope="col" className="w-[7.5rem] py-3 font-normal">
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
        <tbody>
          {players.map((player) => (
            <PlayerLine key={player.id} player={player} onEdit={(patch) => void edit(player.id, patch)} onDelete={() => void remove(player.id)} />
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

const empty = <span className="text-slate">–</span>;

/**
 * One player, one line of text (Jed, Dec 1: "really thin"). The name has its
 * position beside it; stats and storylines show as one line cut off at the
 * column's edge, and a click opens all of them to read and edit.
 */
function PlayerLine({ player, onEdit, onDelete }: { player: PlayerRow; onEdit: (patch: PlayerPatch) => void; onDelete: () => void }) {
  const name = playerName(player);
  const cell = "py-0.5 pr-3 align-middle";
  return (
    <tr className="border-b border-rule">
      <td className={cell}>
        <EditableCell
          oneLine
          label={`${name}'s number`}
          fields={[{ key: "jersey", label: "Number", value: player.jersey ?? "" }]}
          onSave={(v) => onEdit({ jersey: v.jersey })}
        >
          <span className="tabular-nums">{player.jersey ?? "–"}</span>
        </EditableCell>
      </td>
      <td className={cell}>
        <EditableCell
          oneLine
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
      </td>
      <td className={cell}>
        <Pronunciation player={player} onSave={(pronunciation) => onEdit({ pronunciation })} />
      </td>
      <td className={cell}>
        <EditableCell
          oneLine
          label={`${name}'s year`}
          fields={[{ key: "grade", label: "Year", value: player.grade ?? "" }]}
          onSave={(v) => onEdit({ grade: v.grade })}
        >
          {player.grade ?? empty}
        </EditableCell>
      </td>
      <td className={cell}>
        <EditableCell
          oneLine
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
      <td className={cell}>
        <EditableCell
          oneLine
          label={`${name}'s stats`}
          fields={[{ key: "stats", label: "Stats, one line each", value: player.stats.join("\n"), multiline: true }]}
          onSave={(v) => onEdit({ stats: lines(v.stats) })}
        >
          <ListText lines={player.stats} none="Add stats" />
        </EditableCell>
      </td>
      <td className={cell}>
        <EditableCell
          oneLine
          label={`${name}'s storylines`}
          fields={[{ key: "storylines", label: "Storylines, one line each", value: player.storylines.join("\n"), multiline: true }]}
          onSave={(v) => onEdit({ storylines: lines(v.storylines) })}
        >
          <ListText lines={player.storylines} none="Add a storyline" />
        </EditableCell>
      </td>
      <td className="py-0.5 text-right align-middle">
        <IconButton icon={Trash2} label={`Delete ${name}`} tone="danger" onClick={onDelete} />
      </td>
    </tr>
  );
}

/** Every entry on one line, cut off at the cell's edge; the click shows them all. */
function ListText({ lines: entries, none }: { lines: string[]; none: string }) {
  if (entries.length === 0) return <span className="text-slate">{none}</span>;
  return <>{entries.join("; ")}</>;
}

/** "Add pronunciation" in one tap for a player without one (Jed, Dec 1); the saved one reads in its own column. */
function Pronunciation({ player, onSave }: { player: PlayerRow; onSave: (value: string) => void }) {
  const [open, setOpen] = useState(false);
  if (!player.pronunciation && !open) {
    return (
      <Button variant="quiet" className="-ml-3 whitespace-nowrap" onClick={() => setOpen(true)}>
        Add pronunciation
      </Button>
    );
  }
  return (
    <EditableCell
      oneLine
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
    >
      <span className="text-slate">{player.pronunciation}</span>
    </EditableCell>
  );
}

/** The Add player line: a number and a name, then the row is like any other. */
function AddPlayer({ onAdd, onDone }: { onAdd: (fields: { jersey: string; first: string; last: string }) => Promise<boolean>; onDone: () => void }) {
  const [fields, setFields] = useState({ jersey: "", first: "", last: "" });
  const [saving, setSaving] = useState(false);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!fields.last.trim()) return;
    setSaving(true);
    const ok = await onAdd({ jersey: fields.jersey.trim(), first: fields.first.trim(), last: fields.last.trim() });
    setSaving(false);
    if (ok) setFields({ jersey: "", first: "", last: "" });
  }
  return (
    <form onSubmit={submit} className="mt-4 flex flex-wrap items-end gap-6" aria-label="Add a player">
      <LineInput label="#" value={fields.jersey} onChange={(e) => setFields({ ...fields, jersey: e.target.value })} className="w-20" autoFocus />
      <LineInput label="First name" value={fields.first} onChange={(e) => setFields({ ...fields, first: e.target.value })} className="w-48" />
      <LineInput label="Last name" value={fields.last} onChange={(e) => setFields({ ...fields, last: e.target.value })} className="w-48" />
      <Button type="submit" variant="glass" working={saving} disabled={!fields.last.trim()}>
        Add
      </Button>
      <Button variant="quiet" onClick={onDone}>
        Done
      </Button>
    </form>
  );
}
