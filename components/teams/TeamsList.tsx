"use client";

import { Plus, Trash2 } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { Button } from "@/components/ds/Button";
import { SearchLine } from "@/components/ds/LineInput";
import { IconButton, SortHeading } from "@/components/ds/Rows";
import { RowLinkFill, stacked, StackedLabel } from "@/components/ds/stackedTable";
import { StaleWarning } from "@/components/ds/StaleWarning";
import {
  DEFAULT_SORT,
  nextSort,
  readableColor,
  searchTeams,
  sortTeams,
  staleDays,
  teamDetail,
  deletedLine,
  liveTeamLine,
  teamName,
  updatedLabel,
  type Part,
  type Sort,
  type SortKey,
  type TeamRow,
} from "@/lib/teams";
import { cn } from "@/lib/utils";
import { whyNotSaved } from "@/lib/whyNotSaved";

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
  { key: "roster", label: "Roster", className: "lg:w-[7rem]" },
  { key: "stats", label: "Stats", className: "lg:w-[7rem]" },
  { key: "schedule", label: "Schedule", className: "lg:w-[7rem]" },
  { key: "games", label: "Games called", className: "lg:w-[9rem]" },
  { key: "updated", label: "Last updated", className: "lg:w-[9.5rem]" },
];

export function TeamsList({
  teams,
  now,
  onDelete,
  empty,
  create,
  creating = false,
}: {
  teams: TeamRow[];
  /** The time the page was drawn, the same on the server and in the browser. */
  now: number;
  /** Deletes the team for real, once its undo line has closed (or the page is left). False: it wasn't, so the row comes back. */
  onDelete: (id: string) => Promise<boolean | "live"> | void;
  /** What shows when there are no teams at all. */
  empty: ReactNode;
  /** The drop box Add a team opens above the rows (Jed, Dec 2). Given `close`, for its Cancel and once the team is made. */
  create?: (close: () => void) => ReactNode;
  /** Open on the drop box: Home's "Add a team" lands here. */
  creating?: boolean;
}) {
  const [sort, setSort] = useState<Sort>(DEFAULT_SORT);
  const [open, setOpen] = useState(creating);
  const [query, setQuery] = useState("");
  const [pending, setPending] = useState<string[]>([]);
  const [removed, setRemoved] = useState<string[]>([]);
  const [said, setSaid] = useState("");
  const [notDeleted, setNotDeleted] = useState<string | null>(null);
  // The team just deleted: its undo line takes focus when it first shows, and never again (a search can hide and show it).
  const [focusUndo, setFocusUndo] = useState<string | null>(null);
  const focused = useCallback(() => setFocusUndo(null), []);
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
      if (ok === true || ok === undefined) return;
      // It wasn't deleted: the row comes back, with a line saying so.
      setRemoved((ids) => ids.filter((x) => x !== id));
      const team = teamsRef.current.find((t) => t.id === id);
      if (ok === "live" && team) setNotDeleted(liveTeamLine(team));
      else void whyNotSaved("Try again in a moment.").then((why) => setNotDeleted(`${team ? teamName(team) : "That team"} wasn't deleted. ${why}`));
    });
  }, []);

  // Next keeps this page's state for Back and Forward, but leaving deletes what was waiting (below). So when the page is
  // hidden, those rows count as deleted, and Back never shows an undo line for something already gone.
  useLayoutEffect(
    () => () => {
      setPending((ids) => {
        if (ids.length > 0) setRemoved((gone) => [...gone, ...ids]);
        return [];
      });
    },
    [],
  );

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
    if (team.live) return setNotDeleted(liveTeamLine(team));
    timers.current.set(
      team.id,
      setTimeout(() => {
        if (document.activeElement?.closest(`[data-undo="${team.id}"]`)) headingRef.current?.focus();
        commit(team.id);
      }, UNDO_MS),
    );
    setPending((ids) => [...ids, team.id]);
    setFocusUndo(team.id);
    setNotDeleted(null);
    setSaid(deletedLine(team));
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
          <div className="mt-block flex items-end justify-between gap-8 max-md:gap-4">
            <SearchLine
              label="Search teams"
              placeholder="Search teams"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              className="w-full max-w-[28rem]"
            />
            {create ? (
              <Button variant={open ? "glass" : "primary"} className="shrink-0" aria-expanded={open} onClick={() => setOpen((was) => !was)}>
                <Plus aria-hidden="true" />
                Add a team
              </Button>
            ) : null}
          </div>
          {create && open ? <div className="mt-10 max-w-[44rem]">{create(() => setOpen(false))}</div> : null}
          <table className={cn("mt-10 w-full table-fixed border-collapse text-left", stacked.table)}>
            <caption className="sr-only">Your teams. Choose a column heading to sort.</caption>
            <thead className={stacked.head}>
              <tr className={cn("border-b border-edge", stacked.headRow)}>
                {COLUMNS.map((column) => (
                  <th
                    key={column.key}
                    scope="col"
                    aria-sort={sort.key === column.key ? (sort.dir === "asc" ? "ascending" : "descending") : undefined}
                    className={cn("p-0 font-normal", column.className)}
                  >
                    <SortHeading
                      label={column.label}
                      sorted={sort.key === column.key ? sort.dir : null}
                      onSort={() => setSort((s) => nextSort(s, column.key))}
                    />
                  </th>
                ))}
                <th scope="col" className={cn("w-14 p-0", stacked.headGone)}>
                  <span className="sr-only">Delete</span>
                </th>
              </tr>
            </thead>
            <tbody className={stacked.body}>
              {rows.map((team) =>
                pending.includes(team.id) ? (
                  <UndoRow key={team.id} team={team} focus={focusUndo === team.id} onFocused={focused} onUndo={() => undo(team)} />
                ) : (
                  <Row key={team.id} team={team} now={now} onDelete={() => startDelete(team)} />
                ),
              )}
            </tbody>
          </table>
          {notDeleted ? (
            // Below a long list it would be out of sight.
            <p role="alert" ref={intoView} className="mt-6 text-danger">
              {notDeleted}
            </p>
          ) : null}
          {rows.length === 0 ? <p className="mt-6 text-slate">No team matches &ldquo;{query.trim()}&rdquo;.</p> : null}
        </>
      )}
    </>
  );
}

function Row({ team, now, onDelete }: { team: TeamRow; now: number; onDelete: () => void }) {
  const name = teamName(team);
  const color = readableColor(team.color);
  const href = `/teams/${team.id}`;
  return (
    <tr className={cn("group border-b border-rule", stacked.row)}>
      <td className={cn("py-2 pr-6 align-middle", stacked.first, stacked.cell)}>
        {/* A click anywhere on the row opens the team: this link covers its cell and RowLinkFill the others; the warnings and Delete sit above them. */}
        <Link
          href={href}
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
      <PartCell href={href} label="Roster" part={team.roster} now={now} />
      <PartCell href={href} label="Stats" part={team.stats} now={now} />
      <PartCell href={href} label="Schedule" part={team.schedule} now={now} />
      <td className={cn("py-2 align-middle tabular-nums", stacked.rest, stacked.cell)}>
        <StackedLabel>Games called</StackedLabel>
        {team.gamesCalled}
        <RowLinkFill href={href} />
      </td>
      <td className={cn("py-2 align-middle", stacked.rest, stacked.cell)}>
        <StackedLabel>Last updated</StackedLabel>
        {updatedLabel(team.updatedAt, now)}
        <RowLinkFill href={href} />
      </td>
      <td className={cn("py-2 text-right align-middle", stacked.remove, stacked.cell)}>
        <IconButton icon={Trash2} label={`Delete ${name}`} tone="danger" onClick={onDelete} className="relative z-10" />
        <RowLinkFill href={href} />
      </td>
    </tr>
  );
}

function PartCell({ href, label, part, now }: { href: string; label: string; part: Part; now: number }) {
  const days = staleDays(part, now);
  return (
    <td className={cn("py-2 align-middle", stacked.rest, stacked.cell)}>
      <StackedLabel>{label}</StackedLabel>
      <span className={cn("inline-flex min-h-12 items-center", part.has ? "text-ink" : "text-slate")}>
        {part.has ? "Yes" : "No"}
        {days !== null ? (
          <span className="relative z-10 -my-1 ml-0.5">
            <StaleWarning days={days} align="center" />
          </span>
        ) : null}
      </span>
      <RowLinkFill href={href} />
    </td>
  );
}

const intoView = (line: HTMLElement | null) => line?.scrollIntoView({ block: "nearest" });

/** The undo line in a deleted team's place. `focus`: it was just deleted, so Undo takes the keyboard (once). */
function UndoRow({ team, focus, onFocused, onUndo }: { team: TeamRow; focus: boolean; onFocused: () => void; onUndo: () => void }) {
  const ref = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!focus) return;
    ref.current?.focus();
    onFocused();
  }, [focus, onFocused]);
  return (
    <tr data-undo={team.id} className="border-b border-rule">
      <td colSpan={COLUMNS.length + 1} className="h-[76px] py-2 align-middle text-slate">
        {deletedLine(team)}
        <Button ref={ref} variant="quiet" onClick={onUndo} className="ml-1">
          Undo
        </Button>
      </td>
    </tr>
  );
}
