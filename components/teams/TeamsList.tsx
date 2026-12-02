"use client";

import { ArrowDown, ArrowUp, Trash2 } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { SearchLine } from "@/components/ds/LineInput";
import { StaleWarning } from "@/components/ds/StaleWarning";
import {
  DEFAULT_SORT,
  nextSort,
  readableColor,
  searchTeams,
  sortTeams,
  staleDays,
  teamDetail,
  teamName,
  updatedLabel,
  type Part,
  type Sort,
  type SortKey,
  type TeamRow,
} from "@/lib/teams";
import { cn } from "@/lib/utils";

// =============================================================================
// The Teams tab (SPEC, Home Screen, "Teams"; Jed, Dec 1). One row per team,
// rows separated by a thin line and no boxes. The team's name turns its color
// on hover, and its color shows nowhere else. Every column sorts, last updated
// first. The search line sits above the rows. Delete turns the row into an
// undo line for UNDO_MS, and only then is the team deleted (`onDelete`).
// =============================================================================

/** How long a deleted team's undo line stays (Jed, Dec 1: "about 8 seconds"). */
export const UNDO_MS = 8000;

const COLUMNS: { key: SortKey; label: string; className: string }[] = [
  { key: "name", label: "Team", className: "" },
  { key: "roster", label: "Roster", className: "w-[7rem]" },
  { key: "stats", label: "Stats", className: "w-[7rem]" },
  { key: "schedule", label: "Schedule", className: "w-[7rem]" },
  { key: "games", label: "Games called", className: "w-[9rem]" },
  { key: "updated", label: "Last updated", className: "w-[9.5rem]" },
];

export function TeamsList({
  teams,
  now,
  onDelete,
  empty,
}: {
  teams: TeamRow[];
  /** The time the page was drawn, the same on the server and in the browser. */
  now: number;
  /** Deletes the team for real, once its undo line has closed (or the page is left). False: it wasn't, so the row comes back. */
  onDelete: (id: string) => Promise<boolean> | void;
  /** What shows when there are no teams at all. */
  empty: ReactNode;
}) {
  const [sort, setSort] = useState<Sort>(DEFAULT_SORT);
  const [query, setQuery] = useState("");
  const [pending, setPending] = useState<string[]>([]);
  const [removed, setRemoved] = useState<string[]>([]);
  const [said, setSaid] = useState("");
  const [notDeleted, setNotDeleted] = useState<string | null>(null);
  const timers = useRef(new Map<string, ReturnType<typeof setTimeout>>());
  const headingRef = useRef<HTMLHeadingElement>(null);
  const deleteRef = useRef(onDelete);
  const teamsRef = useRef(teams);
  useEffect(() => {
    deleteRef.current = onDelete;
    teamsRef.current = teams;
  }, [onDelete, teams]);

  const commit = useCallback((id: string) => {
    const timer = timers.current.get(id);
    if (timer === undefined) return;
    clearTimeout(timer);
    timers.current.delete(id);
    setPending((ids) => ids.filter((x) => x !== id));
    setRemoved((ids) => [...ids, id]);
    void Promise.resolve(deleteRef.current(id)).then((ok) => {
      if (ok !== false) return;
      // It wasn't deleted: the row comes back, with a line saying so.
      setRemoved((ids) => ids.filter((x) => x !== id));
      const team = teamsRef.current.find((t) => t.id === id);
      setNotDeleted(`${team ? teamName(team) : "That team"} wasn't deleted. Try again in a moment.`);
    });
  }, []);

  // Leaving the page (another tab of the site, or closing it) deletes what's waiting at once.
  useEffect(() => {
    const flush = () => [...timers.current.keys()].forEach(commit);
    const map = timers.current;
    window.addEventListener("pagehide", flush);
    return () => {
      window.removeEventListener("pagehide", flush);
      for (const [id, timer] of map) {
        clearTimeout(timer);
        deleteRef.current(id);
      }
      map.clear();
    };
  }, [commit]);

  const startDelete = (team: TeamRow) => {
    timers.current.set(
      team.id,
      setTimeout(() => {
        if (document.activeElement?.closest(`[data-undo="${team.id}"]`)) headingRef.current?.focus();
        commit(team.id);
      }, UNDO_MS),
    );
    setPending((ids) => [...ids, team.id]);
    setNotDeleted(null);
    setSaid(`${teamName(team)} deleted.`);
  };

  const undo = (team: TeamRow) => {
    clearTimeout(timers.current.get(team.id));
    timers.current.delete(team.id);
    setPending((ids) => ids.filter((x) => x !== team.id));
    setSaid(`${teamName(team)} is back.`);
  };

  const left = useMemo(() => teams.filter((team) => !removed.includes(team.id)), [teams, removed]);
  const rows = useMemo(() => sortTeams(searchTeams(left, query), sort), [left, query, sort]);

  return (
    <>
      <h1 ref={headingRef} tabIndex={-1} className="text-hero font-light focus-visible:outline-none">
        Teams
      </h1>
      <p aria-live="polite" className="sr-only">
        {said}
      </p>
      {left.length === 0 ? (
        <div className="mt-block">{empty}</div>
      ) : (
        <>
          <SearchLine
            label="Search teams"
            placeholder="Search teams"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            className="mt-block max-w-[28rem]"
          />
          <table className="mt-10 w-full table-fixed border-collapse text-left">
            <caption className="sr-only">Your teams. Choose a column heading to sort.</caption>
            <thead>
              <tr className="border-b border-edge">
                {COLUMNS.map((column) => (
                  <th
                    key={column.key}
                    scope="col"
                    aria-sort={sort.key === column.key ? (sort.dir === "asc" ? "ascending" : "descending") : undefined}
                    className={cn("p-0 font-normal", column.className)}
                  >
                    <SortButton column={column} sort={sort} onSort={() => setSort((s) => nextSort(s, column.key))} />
                  </th>
                ))}
                <th scope="col" className="w-14 p-0">
                  <span className="sr-only">Delete</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {rows.map((team) =>
                pending.includes(team.id) ? (
                  <UndoRow key={team.id} team={team} onUndo={() => undo(team)} />
                ) : (
                  <Row key={team.id} team={team} now={now} onDelete={() => startDelete(team)} />
                ),
              )}
            </tbody>
          </table>
          {notDeleted ? (
            <p role="alert" className="mt-6 text-danger">
              {notDeleted}
            </p>
          ) : null}
          {rows.length === 0 ? <p className="mt-6 text-slate">No team matches &ldquo;{query.trim()}&rdquo;.</p> : null}
        </>
      )}
    </>
  );
}

function SortButton({ column, sort, onSort }: { column: (typeof COLUMNS)[number]; sort: Sort; onSort: () => void }) {
  const active = sort.key === column.key;
  const Arrow = sort.dir === "asc" ? ArrowUp : ArrowDown;
  return (
    <button
      type="button"
      onClick={onSort}
      className={cn("inline-flex min-h-12 items-center gap-1.5 py-2 text-left text-slate transition-colors hover:text-ink", active && "text-ink")}
    >
      {column.label}
      <Arrow aria-hidden="true" className={cn("size-4 shrink-0", !active && "invisible")} />
    </button>
  );
}

function Row({ team, now, onDelete }: { team: TeamRow; now: number; onDelete: () => void }) {
  const name = teamName(team);
  const color = readableColor(team.color);
  return (
    <tr className="group relative border-b border-rule">
      <td className="py-2 pr-6 align-middle">
        {/* The link covers the whole row, so a click anywhere opens the team; the warnings and Delete sit above it. */}
        <Link
          href={`/teams/${team.id}`}
          style={color ? ({ "--team": color } as CSSProperties) : undefined}
          className={cn(
            "block text-lead transition-colors duration-200 after:absolute after:inset-0 after:content-[''] focus-visible:outline-none",
            color && "group-focus-within:text-[var(--team)] group-hover:text-[var(--team)]",
            "group-has-[:focus-visible]:underline",
          )}
        >
          {name}
        </Link>
        <span className="block text-slate">{teamDetail(team)}</span>
      </td>
      <PartCell part={team.roster} now={now} />
      <PartCell part={team.stats} now={now} />
      <PartCell part={team.schedule} now={now} />
      <td className="py-2 align-middle tabular-nums">{team.gamesCalled}</td>
      <td className="py-2 align-middle">{updatedLabel(team.updatedAt, now)}</td>
      <td className="py-2 text-right align-middle">
        <button
          type="button"
          onClick={onDelete}
          aria-label={`Delete ${name}`}
          className="relative z-10 inline-flex size-12 items-center justify-center rounded-pill text-slate transition-colors hover:text-danger"
        >
          <Trash2 aria-hidden="true" className="size-5" />
        </button>
      </td>
    </tr>
  );
}

function PartCell({ part, now }: { part: Part; now: number }) {
  const days = staleDays(part, now);
  return (
    <td className="py-2 align-middle">
      <span className={cn("inline-flex min-h-12 items-center", part.has ? "text-ink" : "text-slate")}>
        {part.has ? "Yes" : "No"}
        {days !== null ? (
          <span className="relative z-10 -my-1 ml-0.5">
            <StaleWarning days={days} align="center" />
          </span>
        ) : null}
      </span>
    </td>
  );
}

function UndoRow({ team, onUndo }: { team: TeamRow; onUndo: () => void }) {
  const ref = useRef<HTMLButtonElement>(null);
  useEffect(() => ref.current?.focus(), []);
  return (
    <tr data-undo={team.id} className="border-b border-rule">
      <td colSpan={COLUMNS.length + 1} className="h-[76px] py-2 align-middle text-slate">
        {teamName(team)} deleted.
        <button ref={ref} type="button" onClick={onUndo} className="ml-3 inline-flex min-h-12 items-center px-1 text-azure underline-offset-4 hover:underline">
          Undo
        </button>
      </td>
    </tr>
  );
}
