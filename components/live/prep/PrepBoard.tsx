"use client";

import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { flushSync } from "react-dom";
import { fullName, type LiveTeam } from "@/lib/live/board";
import { alone, compared } from "@/lib/live/prep/compare";
import { teamInfo, type Info } from "@/lib/live/prep/info";
import { ownBoxes } from "@/lib/live/prep/ownBoxes";
import type { BoardOrder, TeamOrders } from "@/lib/live/prep/order";
import { layOut, place, type Child, type View } from "@/lib/live/prep/place";
import { hasUnits, inOrder, moved, onTab, orderOf, startingSections, type Placed, type Section, type Unit } from "@/lib/live/prep/sections";
import type { Cell, PlayerNumbers, StatTable } from "@/lib/live/prep/stats";
import type { RailStory } from "@/lib/storylines/types";
import { cn } from "@/lib/utils";
import { NoPlayers } from "../parts";
import { arrangePrep } from "./arrange";
import { barlow } from "./font";
import { bioOf, nameRoom, numbersOf, oneNumber } from "./numbers";
import { InfoRows, StoryText } from "./pieces";
import { useDrag, type DropTarget } from "./useDrag";
import "./prep.css";

// =============================================================================
// The prep board (Jed, Dec 22): one board per sport, in Boxes or Rows, away
// beside home. Every player is one element with both faces, a direct child of
// their team's grid in either view, so opening one is attribute flips and grid
// lines written to the DOM (../boardWriter.ts, ./arrange.ts), and a player who
// is open stays open through a view switch or a drag. Nothing scrolls (Jed, Dec
// 23): everyone is fitted into their panel, whoever is open. Football has two
// tabs, each one team's offense beside the other's defense.
// =============================================================================

export type PrepBoardProps = {
  sport: string;
  away: LiveTeam;
  home: LiveTeam;
  view?: View;
  /** Every pinned storyline: a player's own go first on their open tile. Their storyline board has them too, so the box and the row don't. */
  rail?: readonly RailStory[];
  orders?: TeamOrders;
  /** Football's tab: whose offense is up, against the other's defense. */
  ball?: "home" | "away";
  /** Called when a player is dropped. Without it nobody can be dragged. */
  onOrder?: (side: "home" | "away", order: BoardOrder) => void;
};

/** TUNING, in px: a panel between two storyline boards on a 1440x900 screen. */
const BETWEEN = 454;

export function PrepBoard({ sport, away, home, view = "boxes", rail = [], orders, ball = "away", onOrder }: PrepBoardProps) {
  return (
    <div className="pb" style={{ "--barlow": barlow.style.fontFamily } as CSSProperties}>
      {[away, home].map((team) => (
        <TeamPanel
          key={team.side}
          sport={sport}
          team={team}
          them={team === away ? home : away}
          view={view}
          rail={rail}
          order={orders?.[team.side] ?? null}
          unit={hasUnits(sport) ? (team.side === ball ? "offense" : "defense") : null}
          onOrder={onOrder}
        />
      ))}
    </div>
  );
}

/** A section that shares its last row is named again there: its first band keeps its key as the board changes. */
const firstRow = (children: readonly Child[], section: Section) => children.find((c) => c.kind === "band" && c.section.key === section.key)?.row;

const vars = (values: Record<string, number>) => values as unknown as CSSProperties;

function TeamPanel({
  sport,
  team,
  them,
  view,
  rail,
  order,
  unit,
  onOrder,
}: {
  sport: string;
  team: LiveTeam;
  them: LiveTeam;
  view: View;
  rail: readonly RailStory[];
  order: BoardOrder | null;
  unit: Unit | null;
  onOrder: PrepBoardProps["onOrder"];
}) {
  const start = useMemo(() => startingSections(team.players, sport), [team.players, sport]);
  const saved = useMemo(() => onTab(inOrder(start, order), unit), [start, order, unit]);
  const info = useMemo(() => {
    const [away, home] = team.side === "away" ? [team, them] : [them, team];
    return teamInfo(team, them, sport, ownBoxes(team, sport, unit, compared(away, home, sport)));
  }, [team, them, sport, unit]);
  // The order while someone is being dragged; dropped, it's the saved one.
  const [draft, setDraft] = useState<Section[] | null>(null);
  const live = useRef<Section[] | null>(null);
  const sections = draft ?? saved;
  const panel = layOut(sections, view, info, { empty: draft !== null, width: BETWEEN });
  const { template, spots } = place(panel.children, panel.cols, () => false);

  const root = useRef<HTMLElement | null>(null);
  const grid = useRef<HTMLDivElement | null>(null);
  const said = useRef<HTMLParagraphElement | null>(null);
  // React drew everyone at rest, sharing the panel evenly: who's open and how much room there is come in before the screen paints.
  useLayoutEffect(() => {
    if (root.current) arrangePrep(root.current);
  });
  // A resized window, or full screen, is a new height to fit.
  useEffect(() => {
    const panel = root.current;
    if (!panel || typeof ResizeObserver === "undefined") return;
    const watch = new ResizeObserver(() => arrangePrep(panel));
    watch.observe(panel);
    return () => watch.disconnect();
  }, []);

  const change = (next: Section[] | null) => {
    live.current = next;
    flushSync(() => setDraft(next));
  };
  const find = (id: string) => {
    const now = live.current ?? saved;
    const section = now.find((s) => s.players.some((p) => p.id === id));
    return section ? { now, section, index: section.players.findIndex((p) => p.id === id) } : null;
  };
  // With no players there's no grid yet: it listens once Refresh info brings some.
  useDrag(grid, Boolean(onOrder) && team.players.length > 0, {
    start: () => change(saved),
    over: (id, target) => {
      const { now } = find(id) ?? {};
      if (now) change(moved(now, id, spotOf(now, target, panel.children)));
    },
    step: (id, by) => {
      const at = find(id);
      if (at) change(stepped(at.now, id, at.section, at.index, by));
    },
    end: (id, keep) => {
      const done = live.current;
      live.current = null;
      flushSync(() => {
        if (keep && done && done !== saved) onOrder?.(team.side, orderOf(done));
        setDraft(null);
      });
    },
    say: (id, what) => {
      const at = find(id);
      if (!said.current || !at) return;
      const { player } = at.section.players[at.index];
      const where = `${at.section.name}, ${at.index + 1} of ${at.section.players.length}`;
      said.current.textContent = {
        up: `Picked up ${player.last}. ${where}. Arrow keys move, Space drops, Escape puts back.`,
        moved: `${player.last}: ${where}.`,
        down: `Dropped ${player.last}. ${where}.`,
        back: `${player.last} is back in place.`,
      }[what];
    },
  });

  const league = team.numbers.find((n) => n.label === "League")?.value;
  // The averages are in the matchup, side by side (StoryBoards.tsx).
  const line = [league && `${league} league`, ...alone(team, them), team.streak, team.coach && `Coach ${team.coach}`].filter(Boolean);
  return (
    <section
      ref={root}
      className="pb-team"
      data-side={team.side}
      aria-label={fullName(team)}
      style={{ "--team": team.color, "--on-team": team.onColor, "--team-text": team.textColor } as CSSProperties}
    >
      <header>
        {/* The top bar has both teams' whole names. */}
        <h2>{team.mascot || team.school}</h2>
        {unit ? <strong>{unit}</strong> : null}
        {team.record ? <b>{team.record}</b> : null}
        {line.length ? <Parts as="p" parts={line} /> : null}
      </header>
      {team.players.length ? (
        <div className="pb-panel">
          <div
            ref={grid}
            data-prep-grid
            data-view={view}
            data-sport={sport}
            data-cols={panel.cols}
            data-drag={onOrder ? "" : undefined}
            className="pb-grid"
            style={{ gridTemplateRows: template }}
          >
            {panel.children.map((child, i) => {
              const spot = spots[i];
              const style: CSSProperties = spot ? { gridRow: spot.row, gridColumn: spot.column } : { display: "none" };
              const item = {
                "data-item": child.kind,
                "data-row": child.row,
                "data-at": child.at,
                "data-span": child.span,
                "data-off": child.hidden ? "" : undefined,
              };
              if (child.kind === "band")
                return (
                  <Band
                    key={`band:${child.section.key}:${child.row === firstRow(panel.children, child.section) ? "" : child.row}`}
                    {...item}
                    section={child.section}
                    view={view}
                    sport={sport}
                    style={style}
                  />
                );
              if (child.kind === "info") return <InfoTile key={`info:${child.info.key}`} {...item} info={child.info} wide={child.span > 1} style={style} />;
              const { placed, section } = child;
              const { player } = placed;
              const numbers = numbersOf(placed, sport);
              const stories = rail.filter((story) => story.playerId === player.id);
              const spotNumber = section.ordered ? child.index + 1 : null;
              return (
                <div
                  key={placed.id}
                  {...item}
                  data-tile={`${team.side}:${placed.id}`}
                  data-key={placed.id}
                  data-player={player.id}
                  data-team={team.side}
                  data-first={section.first || undefined}
                  data-long-name={nameRoom(player.last) > LONG_NAME || undefined}
                  className="pb-tile"
                  style={{ ...style, ...vars({ "--len": nameRoom(player.last), "--say": player.respelling?.length ?? 0 }) }}
                >
                  <button
                    type="button"
                    data-face="rest"
                    aria-label={`Open ${player.first} ${player.last}`}
                    className={view === "boxes" ? "pb-box" : "pb-line pb-row"}
                    draggable={false}
                  >
                    {view === "boxes" ? (
                      <BoxFace placed={placed} numbers={numbers} spot={spotNumber} />
                    ) : (
                      <RowFace placed={placed} numbers={numbers} spot={spotNumber} band={bandOf(section, sport)} />
                    )}
                  </button>
                  <OpenFace placed={placed} numbers={numbers} stories={stories} />
                </div>
              );
            })}
          </div>
        </div>
      ) : (
        <NoPlayers team={team} />
      )}
      {onOrder ? <p ref={said} role="status" className="sr-only" /> : null}
    </section>
  );
}

// -----------------------------------------------------------------------------
// Where a dragged player goes
// -----------------------------------------------------------------------------

/** On a player: their place. On a section's band: its first place. On the team info at a section's end: its last. */
function spotOf(sections: readonly Section[], target: DropTarget, children: readonly Child[]): { section: string; index: number } {
  if (target.kind === "tile") {
    const section = sections.find((s) => s.players.some((p) => p.id === target.key));
    return { section: section?.key ?? "", index: section?.players.findIndex((p) => p.id === target.key) ?? 0 };
  }
  if (target.kind === "band") return { section: target.key, index: 0 };
  const at = children.findIndex((c) => c.kind === "info" && c.info.key === target.key);
  const before = children.slice(0, at).findLast((c) => c.kind === "tile");
  return { section: before?.kind === "tile" ? before.section.key : "", index: Infinity };
}

/** One place along, into the next section at an end. A section that already has this player (a two-way player) is passed over. */
function stepped(sections: Section[], id: string, section: Section, index: number, by: 1 | -1): Section[] {
  const inside = index + by;
  if (inside >= 0 && inside < section.players.length) return moved(sections, id, { section: section.key, index: inside });
  const open = sections.filter((s) => !s.hidden);
  for (let i = open.indexOf(section) + by; open[i]; i += by) {
    const next = moved(sections, id, { section: open[i].key, index: by > 0 ? 0 : Infinity });
    if (next !== sections) return next;
  }
  return sections;
}

// -----------------------------------------------------------------------------
// The pieces
// -----------------------------------------------------------------------------

/** The stat columns in Rows: what the section's numbers are ("" for a column nobody has one for), and whether all of them are season totals. */
function bandOf(section: Section, sport: string): { labels: string[]; totals: boolean } {
  const all = section.players.map((p) => numbersOf(p, sport).rest);
  const labels = section.labels.map((label, i) => {
    const used = new Set(all.flatMap((rest) => (rest[i] ? [rest[i].label] : [])));
    // An upload with totals, not averages: the band says what the numbers are.
    return used.size === 0 ? "" : used.size === 1 ? [...used][0] : label;
  });
  return { labels, totals: all.every((rest) => rest.every((cell) => !cell || cell.total)) };
}

type ItemProps = { style: CSSProperties; "data-item": string };

function Band({ section, view, sport, ...rest }: ItemProps & { section: Section; view: View; sport: string }) {
  if (view === "boxes")
    return (
      <h3 {...rest} data-key={section.key} className="pb-band">
        {section.name}
      </h3>
    );
  const recent = section.players.some((p) => numbersOf(p, sport).recent);
  const { labels } = bandOf(section, sport);
  return (
    <h3 {...rest} data-key={section.key} className="pb-band pb-line">
      <span />
      <span>{section.name}</span>
      {[0, 1, 2].map((i) => (
        <span key={i}>{labels[i] ?? ""}</span>
      ))}
      <span>{recent ? section.recent : ""}</span>
    </h3>
  );
}

function InfoTile({ info, wide, ...rest }: ItemProps & { info: Info; wide: boolean }) {
  return (
    <div {...rest} data-key={info.key} className="pb-info" data-wide={wide || undefined}>
      <h4>{info.title}</h4>
      <InfoRows info={info} />
    </div>
  );
}

/** Facts in a row with a dot between them. They wrap onto more lines, and never in the middle of one (prep.css). */
const Parts = ({ as: Tag = "span", className, parts }: { as?: "span" | "p"; className?: string; parts: readonly (string | null | undefined)[] }) => (
  <Tag className={cn("pb-parts", className)}>
    {parts.filter(Boolean).map((part, i) => (
      <span key={i}>{part}</span>
    ))}
  </Tag>
);

/** First name, then position, then year: in a short box or row, what doesn't fit drops whole. */
const First = ({ placed: { player, position }, alone = false }: { placed: Placed; alone?: boolean }) => (
  <Parts className="pb-first" parts={alone ? [player.first] : [player.first, position, player.grade]} />
);

/** A surname longer than this (nameRoom) takes the box's whole width, under the number and the first name. */
const LONG_NAME = 11;
/** Past this many letters a pronunciation can take two lines in a narrow box. */
const LONG_RESPELLING = 15;
/** Longer than this wraps in a box between two storyline boards on a small laptop. */
const WIDE_RESPELLING = 13;

/** Shrunk to a name, a player keeps one number, or what they play when only that fits (prep.css). */
function Small({ placed, numbers }: { placed: Placed; numbers: PlayerNumbers }) {
  const [one, plays] = [oneNumber(numbers), placed.position];
  return (
    <span className="pb-small" style={vars({ "--one": one.length || 99, "--plays": plays.length || 99 })}>
      {one ? <span>{one}</span> : null}
      {plays ? <span data-plays>{plays}</span> : null}
    </span>
  );
}

type FaceProps = { placed: Placed; numbers: PlayerNumbers; spot: number | null };

function BoxFace({ placed, numbers, spot }: FaceProps) {
  const { player } = placed;
  const cells = numbers.rest.filter((cell) => cell !== null);
  return (
    <>
      <span className="pb-top">
        {spot ? <span className="pb-ord">{spot}</span> : null}
        <span className="pb-no">{player.jersey}</span>
        <span className="pb-who">
          <First placed={placed} alone={!cells.length} />
          <span className="pb-last">{player.last}</span>
        </span>
        <Small placed={placed} numbers={numbers} />
      </span>
      {/* What they play and their year get a line of their own, beside how to say the name when both fit on it. */}
      {cells.length || player.respelling ? (
        <span className="pb-say">
          {cells.length ? <Parts className="pb-plays" parts={[placed.position, player.grade]} /> : null}
          {player.respelling ? (
            <em data-long={player.respelling.length > LONG_RESPELLING || undefined} data-wide={player.respelling.length > WIDE_RESPELLING || undefined}>
              {player.respelling}
            </em>
          ) : null}
        </span>
      ) : null}
      {cells.length ? (
        <span className="pb-stats" data-long={cells.map((cell) => cell.value).join("").length > 11 || undefined}>
          {cells.map((cell) => (
            <span key={cell.label}>
              <b>{cell.value}</b>
              <small>{cell.label}</small>
            </span>
          ))}
        </span>
      ) : (
        <span className="pb-bio">
          {[numbers.other, ...bioOf(placed)].filter(Boolean).map((line, i) => (
            <span key={i}>{line}</span>
          ))}
        </span>
      )}
      <span className="pb-tail">
        {numbers.recent || (numbers.other && cells.length) ? (
          <span className="pb-recent">
            {numbers.recent ? <b>{numbers.recent.label}</b> : null}
            <Parts parts={(numbers.recent?.text ?? numbers.other)?.split(" · ") ?? []} />
          </span>
        ) : null}
      </span>
    </>
  );
}

function RowFace({ placed, numbers, spot, band }: FaceProps & { band: ReturnType<typeof bandOf> }) {
  const { player } = placed;
  return (
    <>
      <span className="pb-no">
        {spot ? <small>{spot}</small> : null}
        {player.jersey}
      </span>
      <span className="pb-who">
        <span className="pb-last">{player.last}</span>
        <span className="pb-say">
          <First placed={placed} />
          {player.respelling ? <em>{player.respelling}</em> : null}
        </span>
      </span>
      {numbers.rest.some(Boolean) ? (
        [0, 1, 2].map((i) => <RowStat key={i} cell={numbers.rest[i]} label={band.labels[i]} totals={band.totals} />)
      ) : (
        <Parts className="pb-bio" parts={numbers.other ? [numbers.other] : [player.height, player.weight, player.hometown]} />
      )}
      <Parts className="pb-recent" parts={numbers.recent?.text.split(" · ") ?? []} />
      <Small placed={placed} numbers={numbers} />
    </>
  );
}

/** A number in its column. One the band doesn't name (a season total among averages) says what it is itself. */
function RowStat({ cell, label = "", totals }: { cell: Cell | null | undefined; label?: string; totals: boolean }) {
  if (!cell) return <b />;
  const own = !label.split("/").includes(cell.label) ? cell.label : cell.total && !totals ? "total" : null;
  return (
    <b style={vars({ "--n": cell.value.length + (own ? own.length * 0.7 : 0) })}>
      {cell.value}
      {own ? <small>{own}</small> : null}
    </b>
  );
}

function OpenFace({ placed, numbers, stories }: { placed: Placed; numbers: PlayerNumbers; stories: readonly RailStory[] }) {
  const { player, position } = placed;
  const about = [player.first, position, player.grade, player.height, player.weight, numbers.tables.length ? null : player.hometown]
    .filter(Boolean)
    .join(" · ");
  return (
    <article data-face="open" hidden aria-label={`${player.first} ${player.last}, open`} className="pb-open">
      <header>
        <span className="pb-no">{player.jersey}</span>
        <div>
          <p>{about}</p>
          <h4>{player.last}</h4>
        </div>
        {player.respelling ? <em>{player.respelling}</em> : null}
        <span data-partner-tag className="pb-partner">
          Opened by your partner
        </span>
        <button type="button" data-close aria-label={`Close ${player.first} ${player.last}`}>
          ×
        </button>
      </header>
      <div className="pb-body">
        {stories.length || player.facts.length ? (
          <div className="pb-notes">
            {stories.map((story) => (
              <p key={story.key} data-check="story" className="pb-story">
                <StoryText story={story} />
              </p>
            ))}
            {player.facts.map((fact, i) => (
              <p key={i} data-check="fact">
                {fact}
              </p>
            ))}
          </div>
        ) : null}
        {numbers.tables.length ? (
          <div className="pb-tables">
            {numbers.tables.map((table, i) => (
              <Stats key={i} table={table} />
            ))}
          </div>
        ) : null}
      </div>
    </article>
  );
}

/** A player's stat table. A scoring word ("Bucket, Pruitt!") puts the scoring columns first: CSS order on the row's grid, no render. */
function Stats({ table }: { table: StatTable }) {
  return (
    <table style={vars({ "--n": table.cols.length })}>
      <thead>
        <tr>
          <td />
          {table.cols.map((col, i) => (
            <th key={i} scope="col" data-scoring-stat={col.scoring ? "" : undefined}>
              {col.label}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {table.rows.map((row) => (
          <tr key={row.name}>
            <th scope="row">{row.name}</th>
            {row.cells.map((cell, i) => (
              <td
                key={i}
                data-scoring-stat={table.cols[i].scoring ? "" : undefined}
                {...(cell === null ? {} : { "data-check": "stat", "data-words": `${row.name} ${table.cols[i].label}` })}
              >
                {cell}
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}
