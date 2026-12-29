"use client";

import { Plus, Trash2 } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { Button, ButtonLink, buttonClass } from "@/components/ds/Button";
import { SearchLine } from "@/components/ds/LineInput";
import { IconButton, SortHeading } from "@/components/ds/Rows";
import { Switch } from "@/components/ds/Switch";
import {
  COMPLETED_SORT,
  SCHEDULED_SORT,
  hasPassed,
  matchup,
  nextGameSort,
  searchGames,
  sortGames,
  whenLabel,
  type GameRow,
  type GameSort,
  type GameSortKey,
} from "@/lib/games";
import { cn } from "@/lib/utils";

// =============================================================================
// The Games tab (SPEC, Home Screen "Games" and "Scheduled Games"; Jed, Dec 2).
// A large Create game button at the top, one search line, then scheduled games
// in their own table above completed ones. A game that's live (started, not
// ended) sits above them all in "Live now", with Resume (Jed, Dec 3), so a
// closed tab never loses the game. Rows have a thin line between them
// and no boxes. Every column sorts. Delete turns a row into an undo line for
// UNDO_MS, as on Teams. A scheduled row also has its start time, a reminder
// email switch, and Test board, Invite, Print and Start game.
// =============================================================================

/** How long a deleted game's undo line stays: the same as Teams. */
export const UNDO_MS = 8000;

export interface GameLinks {
  /** A click on a scheduled row: Create Game, filled in, to change it. */
  edit: (game: GameRow) => string;
  testBoard: (game: GameRow) => string;
  invite: (game: GameRow) => string;
  /** A scheduled game's Print (Jed, Dec 6): its board or partner sheet on paper. */
  print: (game: GameRow) => string;
  start: (game: GameRow) => string;
  /** A live game's Resume: its live screen. */
  resume: (game: GameRow) => string;
  liveStats: (game: GameRow) => string;
  /** A click on a completed row: its recap, where the score can be added or changed (Jed, Dec 5). */
  recap: (game: GameRow) => string;
}

const subscribeNever = () => () => {};
/** The browser's time zone, so a time reads as the announcer's own; undefined on the server. */
export function useTimeZone(): string | undefined {
  return useSyncExternalStore(
    subscribeNever,
    () => Intl.DateTimeFormat().resolvedOptions().timeZone,
    () => undefined,
  );
}

export function GamesList({
  games,
  now,
  links,
  createHref,
  onDelete,
  onReminders,
  remindersOff = false,
  liveStats = false,
}: {
  games: GameRow[];
  /** The time the page was drawn, the same on the server and in the browser. */
  now: number;
  links: GameLinks;
  createHref: string;
  /** Deletes the game for real, once its undo line has closed (or the page is left). False: it wasn't, so the row comes back. */
  onDelete: (id: string) => Promise<boolean> | void;
  /** Saves a game's reminder switch. False: it didn't save, so the switch goes back. */
  onReminders: (id: string, on: boolean) => Promise<boolean>;
  /** The profile's reminder emails are off, which wins over every game's switch (Jed, Dec 2). */
  remindersOff?: boolean;
  /** This account may link a basketball game to SIDEARM's live stats (Jed, Dec 29). */
  liveStats?: boolean;
}) {
  const timeZone = useTimeZone();
  const [query, setQuery] = useState("");
  const [scheduledSort, setScheduledSort] = useState<GameSort>(SCHEDULED_SORT);
  const [completedSort, setCompletedSort] = useState<GameSort>(COMPLETED_SORT);
  const [pending, setPending] = useState<string[]>([]);
  const [removed, setRemoved] = useState<string[]>([]);
  const [reminders, setReminders] = useState<Record<string, boolean>>({});
  const [said, setSaid] = useState("");
  const [problem, setProblem] = useState<string | null>(null);
  const timers = useRef(new Map<string, ReturnType<typeof setTimeout>>());
  const deleteRef = useRef(onDelete);
  const gamesRef = useRef(games);
  useEffect(() => {
    deleteRef.current = onDelete;
    gamesRef.current = games;
  }, [onDelete, games]);

  const commit = useCallback((id: string) => {
    const timer = timers.current.get(id);
    if (timer === undefined) return;
    clearTimeout(timer);
    timers.current.delete(id);
    setPending((ids) => ids.filter((x) => x !== id));
    setRemoved((ids) => [...ids, id]);
    void Promise.resolve(deleteRef.current(id)).then((ok) => {
      if (ok !== false) return;
      setRemoved((ids) => ids.filter((x) => x !== id));
      const game = gamesRef.current.find((g) => g.id === id);
      setProblem(`${game ? matchup(game) : "That game"} wasn't deleted. Try again in a moment.`);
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

  // Leaving the page deletes what's waiting at once.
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

  const startDelete = (game: GameRow) => {
    timers.current.set(
      game.id,
      setTimeout(() => commit(game.id), UNDO_MS),
    );
    setPending((ids) => [...ids, game.id]);
    setProblem(null);
    setSaid(`${matchup(game)} deleted.`);
  };

  const undo = (game: GameRow) => {
    clearTimeout(timers.current.get(game.id));
    timers.current.delete(game.id);
    setPending((ids) => ids.filter((x) => x !== game.id));
    setSaid(`${matchup(game)} is back.`);
  };

  const toggleReminders = async (game: GameRow, on: boolean) => {
    setReminders((known) => ({ ...known, [game.id]: on }));
    if (!(await onReminders(game.id, on))) {
      setReminders((known) => ({ ...known, [game.id]: !on }));
      setProblem("That didn't save. Try again in a moment.");
    }
  };

  const left = useMemo(() => games.filter((game) => !removed.includes(game.id)), [games, removed]);
  const found = useMemo(() => searchGames(left, query, timeZone), [left, query, timeZone]);
  const live = found.filter((game) => game.kind === "live");
  const scheduled = sortGames(
    found.filter((game) => game.kind === "scheduled"),
    scheduledSort,
  );
  const completed = sortGames(
    found.filter((game) => game.kind === "completed"),
    completedSort,
  );

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-6">
        <h1 className="text-hero font-light">Games</h1>
        <ButtonLink href={createHref} className="min-h-14 px-8 text-lead">
          <Plus aria-hidden="true" />
          Create game
        </ButtonLink>
      </div>
      <p aria-live="polite" className="sr-only">
        {said}
      </p>

      {left.length > 0 ? (
        <SearchLine
          label="Search games"
          placeholder="Search games"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          className="mt-block max-w-[28rem]"
        />
      ) : null}
      {problem ? (
        <p role="alert" className="mt-6 text-danger">
          {problem}
        </p>
      ) : null}

      {live.length > 0 ? (
        <section aria-labelledby="live-games" className="mt-block">
          <h2 id="live-games" className="text-title font-light">
            Live now
          </h2>
          <ul className="mt-4 border-t border-edge">
            {live.map((game) => (
              <li key={game.id} className="flex flex-wrap items-center justify-between gap-4 border-b border-rule py-3">
                <span className="text-lead">{matchup(game)}</span>
                <span className="flex gap-2">
                  {liveStats && game.liveStats ? <RowLink href={links.liveStats(game)}>Live stats</RowLink> : null}
                  <ButtonLink href={links.resume(game)} className="min-h-12 px-8 text-lead" aria-label={`Resume ${matchup(game)}`}>
                    Resume
                  </ButtonLink>
                </span>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <section aria-labelledby="scheduled-games" className={live.length > 0 ? "mt-section" : "mt-block"}>
        <h2 id="scheduled-games" className="text-title font-light">
          Scheduled
        </h2>
        {remindersOff && scheduled.length > 0 ? <p className="mt-2 text-slate">Reminder emails are off in your profile.</p> : null}
        <GameTable
          caption="Your scheduled games. Choose a column heading to sort."
          rows={scheduled}
          sort={scheduledSort}
          onSort={(key) => setScheduledSort((s) => nextGameSort(s, key))}
          columns={[
            { key: "when", label: "Date", className: "w-[11rem]" },
            { key: "teams", label: "Teams", className: "" },
            { key: "partner", label: "Partner", className: "w-[6rem]" },
            { key: null, label: "Reminder emails", className: "w-[9rem]" },
          ]}
          empty={query.trim() ? `No scheduled game matches “${query.trim()}”.` : "No games scheduled."}
          renderRow={(game) =>
            pending.includes(game.id) ? (
              <UndoRow key={game.id} game={game} span={5} onUndo={() => undo(game)} />
            ) : (
              <tr key={game.id} className={cn("group relative border-b border-rule", hasPassed(game, now) && "[&_[data-dim]]:text-slate")}>
                <td className="py-3 pr-6 align-top">
                  <span data-dim>
                    <When label={timeZone ? whenLabel(game, timeZone) : null} />
                  </span>
                  {/* Slate alone is close to ink, so a passed game also says so (Jed, Dec 3). */}
                  {hasPassed(game, now) ? <span className="block font-medium text-slate">Passed</span> : null}
                </td>
                <td className="py-3 pr-6 align-top">
                  {/* The link covers the row, so a click anywhere opens the game to change it; the buttons sit above it. */}
                  <Link
                    data-dim
                    href={links.edit(game)}
                    className="block min-h-12 content-center text-lead after:absolute after:inset-0 after:content-[''] focus-visible:outline-none group-has-[:focus-visible]:underline"
                  >
                    {matchup(game)}
                  </Link>
                  <div className="relative z-10 mt-2 flex flex-wrap gap-2">
                    <RowLink href={links.testBoard(game)}>Test board</RowLink>
                    <RowLink href={links.invite(game)}>Invite</RowLink>
                    <RowLink href={links.print(game)}>Print</RowLink>
                    {liveStats && game.liveStats ? <RowLink href={links.liveStats(game)}>Live stats</RowLink> : null}
                    <RowLink href={links.start(game)} primary>
                      Start game
                    </RowLink>
                  </div>
                </td>
                <td className="py-3 align-top">
                  <span className="block min-h-12 content-center">{game.partner ? "Y" : "N"}</span>
                </td>
                <td className="py-3 align-top">
                  <Switch
                    hideLabel
                    label={`Reminder emails for ${matchup(game)}`}
                    checked={reminders[game.id] ?? game.reminders}
                    disabled={remindersOff}
                    onChange={(on) => void toggleReminders(game, on)}
                    className="relative z-10"
                  />
                </td>
                <td className="py-3 text-right align-top">
                  <IconButton icon={Trash2} label={`Delete ${matchup(game)}`} tone="danger" onClick={() => startDelete(game)} className="relative z-10" />
                </td>
              </tr>
            )
          }
        />
      </section>

      <section aria-labelledby="completed-games" className="mt-section">
        <h2 id="completed-games" className="text-title font-light">
          Completed
        </h2>
        <GameTable
          caption="Your completed games. Choose a column heading to sort."
          rows={completed}
          sort={completedSort}
          onSort={(key) => setCompletedSort((s) => nextGameSort(s, key))}
          columns={[
            { key: "when", label: "Date", className: "w-[11rem]" },
            { key: "teams", label: "Teams", className: "" },
            { key: "partner", label: "Partner", className: "w-[6rem]" },
            { key: "score", label: "Final score", className: "w-[9rem]" },
          ]}
          empty={query.trim() ? `No completed game matches “${query.trim()}”.` : "No games called yet."}
          renderRow={(game) =>
            pending.includes(game.id) ? (
              <UndoRow key={game.id} game={game} span={5} onUndo={() => undo(game)} />
            ) : (
              <tr key={game.id} className="group relative border-b border-rule">
                <td className="py-2 pr-6 align-middle">
                  <When label={timeZone ? whenLabel(game, timeZone) : null} />
                </td>
                <td className="py-2 pr-6 align-middle">
                  {game.guest ? (
                    // Called as someone else's booth partner: the game has no recap of its own (Jed, Dec 6).
                    <span className="block min-h-12 content-center text-lead">
                      {matchup(game)}
                      <span className="block text-body text-slate">As booth partner</span>
                    </span>
                  ) : (
                    // The link covers the row, so a click anywhere opens the game's recap (Jed, Dec 5); Delete sits above it.
                    <Link
                      href={links.recap(game)}
                      className="block min-h-12 content-center text-lead after:absolute after:inset-0 after:content-[''] focus-visible:outline-none group-has-[:focus-visible]:underline"
                    >
                      {matchup(game)}
                    </Link>
                  )}
                </td>
                <td className="py-2 align-middle">{game.partner ? "Y" : "N"}</td>
                <td className="py-2 align-middle tabular-nums">{game.finalScore ?? "—"}</td>
                <td className="py-2 text-right align-middle">
                  <IconButton icon={Trash2} label={`Delete ${matchup(game)}`} tone="danger" onClick={() => startDelete(game)} className="relative z-10" />
                </td>
              </tr>
            )
          }
        />
      </section>
    </>
  );
}

/** "Tue, Dec 1" over "7:00 PM", so a date never wraps mid-way. */
export function When({ label }: { label: string | null }) {
  // Until the browser says its time zone, the cell keeps its space and shows nothing, so the server's zone never shows.
  if (label === null) return <span aria-hidden="true" className="block min-h-12" />;
  const cut = label.lastIndexOf(", ");
  const hasTime = /\d:\d\d/.test(label.slice(cut + 2));
  return (
    <span className="block py-1">
      <span className="block">{hasTime ? label.slice(0, cut) : label}</span>
      {hasTime ? <span className="block text-slate">{label.slice(cut + 2)}</span> : null}
    </span>
  );
}

function RowLink({ href, primary = false, children }: { href: string; primary?: boolean; children: string }) {
  return (
    <Link href={href} className={buttonClass(primary ? "primary" : "glass", "min-h-11 px-5")}>
      {children}
    </Link>
  );
}

function GameTable({
  caption,
  rows,
  sort,
  onSort,
  columns,
  empty,
  renderRow,
}: {
  caption: string;
  rows: GameRow[];
  sort: GameSort;
  onSort: (key: GameSortKey) => void;
  columns: { key: GameSortKey | null; label: string; className: string }[];
  empty: string;
  renderRow: (game: GameRow) => ReactNode;
}) {
  if (rows.length === 0) return <p className="mt-4 text-slate">{empty}</p>;
  return (
    <table className="mt-4 w-full table-fixed border-collapse text-left">
      <caption className="sr-only">{caption}</caption>
      <thead>
        <tr className="border-b border-edge">
          {columns.map((column) => (
            <th
              key={column.label}
              scope="col"
              aria-sort={column.key && sort.key === column.key ? (sort.dir === "asc" ? "ascending" : "descending") : undefined}
              className={cn("p-0 font-normal", column.className)}
            >
              {column.key ? (
                <SortHeading label={column.label} sorted={sort.key === column.key ? sort.dir : null} onSort={() => onSort(column.key!)} />
              ) : (
                <span className="inline-flex min-h-12 items-center py-2 text-slate">{column.label}</span>
              )}
            </th>
          ))}
          <th scope="col" className="w-14 p-0">
            <span className="sr-only">Delete</span>
          </th>
        </tr>
      </thead>
      <tbody>{rows.map(renderRow)}</tbody>
    </table>
  );
}

/** The undo line in a deleted game's place; Undo takes the keyboard. */
function UndoRow({ game, span, onUndo }: { game: GameRow; span: number; onUndo: () => void }) {
  const ref = useRef<HTMLButtonElement>(null);
  useEffect(() => ref.current?.focus(), []);
  return (
    <tr className="border-b border-rule">
      <td colSpan={span} className="h-[76px] py-2 align-middle text-slate">
        {matchup(game)} deleted.
        <Button ref={ref} variant="quiet" onClick={onUndo} className="ml-1">
          Undo
        </Button>
      </td>
    </tr>
  );
}
