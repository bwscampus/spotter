"use client";

import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type MouseEvent, type RefObject } from "react";
import { flushSync } from "react-dom";
import { fullName, type LiveTeam } from "@/lib/live/board";
import { teamKey } from "@/lib/live/said/items";
import { moved, orderKeeping, type Section } from "@/lib/live/prep/sections";
import { fit } from "@/lib/yourBoard/fit";
import { GAMES, nextGames } from "@/lib/yourBoard/info";
import type { BoardLayout } from "@/lib/yourBoard/layout";
import { edit } from "@/lib/yourBoard/edit";
import { cast, dress, sayLines, groupsOf, guessTall, planBoard, type Drawn, type Item, type Side } from "@/lib/yourBoard/plan";
import type { Group } from "@/lib/yourBoard/who";
import type { BoardProps } from "../parts";
import { barlow } from "../prep/font";
import { nameRoom } from "../prep/numbers";
import { Schedules } from "../prep/Games";
import { StoryText } from "../prep/pieces";
import { useDrag, type DropTarget } from "../prep/useDrag";
import { archivo } from "./font";
import { arrangeYours, forget, keepBoard } from "./arrange";
import { Field, InfoLine, InfoParts, OpenFace, RestFace, vars } from "./faces";
import "./yours.css";

// =============================================================================
// An uploaded board on the live screen (Jed, Dec 26): the announcer's own
// layout (lib/yourBoard/layout.ts) with these two teams in it. Every piece is
// one element, placed by ./arrange.ts, so opening a player is a few attributes
// and styles written to the DOM and never a React render (TECH_RULES rule 1).
// Everyone is drawn once: in their group, in the strip under it, or, in
// football, out of sight until they're called.
// =============================================================================

/** The page a layout is planned for before the screen's own size is known. */
const PAGE = { width: 1424, height: 786 };

const EMPTY: Item[] = [];
const EMPTY_RAIL: NonNullable<BoardProps["rail"]> = [];

/** The layout with its teams in each other's places (Jed, Dec 30): the same change the board's editor makes. */
const flippedOf = (layout: BoardLayout): BoardLayout => edit(layout, [{ do: "teams", how: "swap" }]).layout;

export function YourBoard({ layout: made, away, home, rail = EMPTY_RAIL, orders, ball = "away", flip = false, onOrder }: BoardProps & { layout: BoardLayout }) {
  const layout = useMemo(() => (flip ? flippedOf(made) : made), [made, flip]);
  const teams = useMemo(() => ({ away, home, ball }), [away, home, ball]);
  // The order while someone is being dragged; dropped, it's the saved one.
  const [draft, setDraft] = useState<{ side: Side; groups: Group[] } | null>(null);
  const saved = useMemo(() => {
    const who = cast(layout.sport, teams);
    const of = (key: "a" | "b") => groupsOf(layout, key, who[key].team, who[key].unit, orders?.[who[key].team.side] ?? null);
    return { a: of("a"), b: of("b"), sideOf: { a: who.a.team.side, b: who.b.team.side } };
  }, [layout, teams, orders]);
  const plan = useMemo(() => {
    const now = (key: "a" | "b") => (draft?.side === saved.sideOf[key] ? draft.groups : saved[key]);
    return planBoard(layout, teams, { groups: { a: now("a"), b: now("b") }, rail, orders });
  }, [layout, teams, rail, saved, draft, orders]);
  // A first guess, for the server's drawing: the real sizes come in before the screen paints.
  const guess = useMemo(() => fit(plan.zone, { ...PAGE, open: [], tall: guessTall(plan.items) }), [plan]);

  const stage = useRef<HTMLDivElement | null>(null);
  useLayoutEffect(() => {
    const el = stage.current;
    if (!el) return;
    keepBoard(el, { zone: plan.zone, sizes: new Map(plan.items.flatMap((item) => (item.is === "tile" ? [[item.id, item.size] as const] : []))) });
    arrangeYours(el);
  }, [plan]);
  useEffect(() => {
    const el = stage.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const watch = new ResizeObserver(() => arrangeYours(el));
    watch.observe(el);
    let here = true;
    void document.fonts?.ready.then(() => {
      if (!here) return;
      forget(el);
      arrangeYours(el);
    });
    return () => {
      here = false;
      watch.disconnect();
    };
  }, []);

  const keyOf = (side: Side) => (saved.sideOf.a === side ? "a" : "b");
  /** A team's groups before anyone was dragged or taken off. */
  const startOf = (side: Side) => {
    const { team, unit } = cast(layout.sport, teams)[keyOf(side)];
    return groupsOf(layout, keyOf(side), team, unit, null);
  };
  const { look } = layout;
  const style = (item: Item): CSSProperties => {
    const box = guess.boxes.get(item.id);
    return box ? { left: `${box.x}px`, top: `${box.y}px`, width: `${box.w}px`, height: `${box.h}px` } : { display: "none" };
  };
  const mine = (side: Side) =>
    plan.items.filter((item) => (item.is === "tile" || item.is === "band" || item.is === "spot" || item.is === "tag") && item.side === side);
  const shared = plan.items.filter((item) => item.is !== "tile" && item.is !== "band" && item.is !== "spot" && item.is !== "tag");
  const teamStyle = (team: LiveTeam) => vars({ "--team": team.color, "--on-team": team.onColor, "--team-text": team.textColor });

  /** The two teams in the order the page has them. Football's halves change hands, so it's always away, home. */
  const homeFirst = layout.sport !== "football" && plan.items.find((item) => item.is === "team")?.team.side === "home";
  const compared = homeFirst ? [home, away] : [away, home];
  const onLeft = plan.items.find((item) => item.is === "team")?.team ?? away;

  const draw = (item: Drawn) => {
    const base = {
      "data-yb": item.id,
      "data-is": item.is,
      "data-n": item.n,
      "data-spare": item.spare ? "" : undefined,
      "data-kinds": item.kinds?.join(" ") || undefined,
      style: style(item),
    };
    switch (item.is) {
      case "team":
        return <TeamBar key={item.id} {...base} item={item} style={{ ...base.style, ...teamStyle(item.team) }} />;
      case "stories":
        return (
          <section
            key={item.id}
            {...base}
            className="yb-block"
            aria-label={item.team ? `${item.team.school || item.team.mascot} ${item.title.toLowerCase()}` : item.title}
            style={item.team ? { ...base.style, ...teamStyle(item.team) } : base.style}
          >
            {item.team ? (
              <h3 className="yb-band yb-whose">
                <b>{item.team.school || item.team.mascot}</b>
                <span>{item.title}</span>
              </h3>
            ) : (
              <h3 className="yb-band">{item.title}</h3>
            )}
            <ul data-stories className="yb-stories" data-many={item.stories.length > 4 ? "" : undefined}>
              {item.stories.map((story) => (
                <li key={story.key} data-story data-story-key={story.key} data-check="story" data-story-player={story.playerId ?? undefined}>
                  <i aria-hidden style={{ background: story.side === "both" ? "var(--ink)" : (story.side === "away" ? away : home).color }} />
                  <span>
                    <StoryText story={story} />
                  </span>
                </li>
              ))}
            </ul>
          </section>
        );
      case "matchup":
        return (
          <section key={item.id} {...base} className="yb-block yb-info" aria-label={item.title}>
            <h3 className="yb-band">
              <span>{item.title}</span>
              <button type="button" data-all aria-label={`All of ${item.title}`} onClick={showAll}>
                All
              </button>
            </h3>
            <div className="yb-rows">
              <table className="yb-matchup">
                <thead>
                  <tr>
                    <td />
                    {compared.map((team) => (
                      <th key={team.side} scope="col" style={{ borderColor: team.color }}>
                        <span>{team.school}</span>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {item.rows.map((row) => (
                    <tr key={row.label}>
                      <th scope="row">{row.label}</th>
                      {compared.map(({ side }) => (
                        <td key={side} {...(row[side] ? { "data-check": "team", "data-item": teamKey(side, row.label) } : {})}>
                          {row[side]}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        );
      case "info":
        return (
          <section key={item.id} {...base} className="yb-block yb-info" data-least={leastInfo(item)}>
            <h3 className="yb-band">
              <span>{item.title}</span>
              <ScheduleButton parts={item.parts} />
              {/* A box cut short, or down to its heading, opens over the board: nothing is out of reach. */}
              <button type="button" data-all aria-label={`All of ${item.title}`} onClick={showAll}>
                All
              </button>
            </h3>
            <InfoParts parts={item.parts} named={item.named} sport={layout.sport} />
          </section>
        );
      case "line":
        return (
          <p key={item.id} {...base} className="yb-oneline">
            {item.infos.map((info) =>
              GAMES.has(info.kind) && item.team.results.length ? (
                <button key={info.key} type="button" data-schedule={item.side} aria-expanded="false">
                  <InfoLine info={info} team={item.team} sport={layout.sport} />
                </button>
              ) : (
                <InfoLine key={info.key} info={info} team={item.team} sport={layout.sport} />
              ),
            )}
          </p>
        );
      case "chips":
        return (
          <dl key={item.id} {...base} className="yb-chips">
            {item.pairs.map(([label, value], i) => (
              <div key={`${label}-${i}`} data-check="team" data-item={item.kinds?.every((kind) => kind === "stats") ? teamKey(item.side, label) : undefined}>
                <dt>{label}</dt>
                <dd>{value}</dd>
              </div>
            ))}
          </dl>
        );
      case "field": {
        const team = item.side === "home" ? home : away;
        return (
          <div
            key={item.id}
            {...base}
            className="yb-field"
            style={{ ...base.style, ...teamStyle(team) }}
            role="group"
            aria-label={`${fullName(team)} in the field`}
          >
            <Field spots={item.spots} pitcher={item.pitcher} team={team} />
          </div>
        );
      }
      case "list": {
        const team = item.side === "home" ? home : away;
        return (
          <section
            key={item.id}
            {...base}
            className="yb-list"
            style={{ ...base.style, ...teamStyle(team), ...vars({ "--across": item.across, "--rows": Math.ceil(item.players.length / item.across) }) }}
          >
            <h3 className="yb-band">{item.title}</h3>
            <div>
              {item.players.map((player) => (
                <button
                  key={player.id}
                  type="button"
                  data-opens={`${item.side}:${player.id}`}
                  data-long={nameRoom(player.last) > 9 || undefined}
                  style={vars({ "--len": nameRoom(player.last) })}
                >
                  <b>{player.jersey}</b> <span>{player.last}</span>
                </button>
              ))}
            </div>
          </section>
        );
      }
      case "band":
        return (
          <h3
            key={item.id}
            {...base}
            data-item="band"
            data-key={item.group.key}
            className="yb-band yb-head"
            data-table={item.columns ? "" : undefined}
            style={{ ...base.style, ...(item.template ? { gridTemplateColumns: item.template } : {}) }}
          >
            {item.columns && item.face?.at === "before" ? item.columns.map((label) => <small key={label}>{label}</small>) : null}
            {item.columns ? <span className="yb-titled">{item.group.name}</span> : <span>{item.group.name}</span>}
            {item.columns && item.face?.at !== "before" ? item.columns.map((label) => <small key={label}>{label}</small>) : null}
          </h3>
        );
      case "spot":
        return (
          <p key={item.id} {...base} className="yb-band yb-spot" data-second={item.second ? "" : undefined} data-listed={item.listed ? "" : undefined}>
            {item.label === "SLOT" ? "Slot" : item.label}
          </p>
        );
      case "tag":
        return (
          <h3 key={item.id} {...base} data-item="band" data-key={item.group.key} className="yb-tag">
            {item.group.block?.title ?? item.group.name}
          </h3>
        );
      case "tile": {
        const { player } = item.placed;
        const stories = rail.filter((story) => story.playerId === player.id);
        const box = guess.boxes.get(item.id);
        const says = player.respelling && (item.stacked || item.dress.say === "under") ? player.respelling : "";
        const { lines, lean, sub, say } = dress(item.size, box?.h ?? 0, sayLines(item.size, box?.w ?? 0, says), box?.w);
        const mode = guess.modes.get(item.id);
        return (
          <div
            key={item.id}
            {...base}
            data-item="tile"
            data-tile={item.id}
            data-key={player.id}
            data-player={player.id}
            data-team={item.side}
            data-off={item.group ? undefined : ""}
            data-lead={item.lead ? "" : undefined}
            data-mode={mode === "behind" ? "chip" : mode}
            data-behind={mode === "behind" ? "" : undefined}
            data-lean={lean ? "" : undefined}
            data-says={says || undefined}
            data-unsaid={say === 0 ? "" : undefined}
            data-bare={lines === 0 ? "" : undefined}
            className="yb-tile"
            style={{
              ...base.style,
              ...vars({ "--len": nameRoom(player.last), "--all": nameRoom(`${player.first} ${player.last}`), "--lines": lines, "--sub": sub, "--say": say }),
            }}
          >
            <RestFace item={item} stories={stories} sport={layout.sport} look={look} />
            <OpenFace item={item} stories={stories} sport={layout.sport} look={look} />
          </div>
        );
      }
    }
  };

  return (
    <div
      ref={stage}
      data-yours
      className="yb"
      data-number={look.number}
      data-name={look.name}
      data-caps={look.caps || undefined}
      data-first={look.first}
      data-tinted={look.tinted || undefined}
      data-given={look.first}
      data-lines={look.lines}
      data-corners={look.corners}
      data-shade={look.shade || undefined}
      data-joined={look.joined || undefined}
      style={vars({
        "--barlow": barlow.style.fontFamily,
        "--archivo": archivo.style.fontFamily,
        ...(look.inks.season ? { "--season": `var(--${look.inks.season})` } : {}),
        ...(look.inks.second ? { "--second": `var(--${look.inks.second})` } : {}),
        ...(look.inks.last ? { "--last": `var(--${look.inks.last})` } : {}),
      })}
    >
      <div data-layer className="yb-layer">
        {shared.map(draw)}
      </div>
      {[away, home].map((team) => (
        <TeamLayer
          key={team.side}
          team={team}
          style={teamStyle(team)}
          saved={saved[keyOf(team.side)]}
          onDraft={(groups) => setDraft(groups ? { side: team.side, groups } : null)}
          onOrder={onOrder ? (done) => onOrder(team.side, orderKeeping(done, startOf(team.side), orders?.[team.side])) : undefined}
        >
          {(team.players.length ? mine(team.side) : EMPTY).map(draw)}
        </TeamLayer>
      ))}
      <Schedules left={onLeft} right={onLeft === home ? away : home} />
    </div>
  );
}

/** On a box about a team's games: its whole schedule, or both teams' when the box has both. */
function ScheduleButton({ parts }: { parts: Extract<Item, { is: "info" }>["parts"] }) {
  const sides = parts.filter(({ team, infos }) => team.results.length > 0 && infos.some((info) => GAMES.has(info.kind))).map(({ team }) => team.side);
  return sides.length ? (
    <button type="button" data-schedule={sides.join(" ")} aria-expanded="false" className="yb-schedule" data-paper-hide>
      Schedule
    </button>
  ) : null;
}

/** The least a box of team info says anything at: its heading, whose it is, the columns' names and a line. */
const leastInfo = ({ parts, named }: Extract<Item, { is: "info" }>) => {
  // Every team's last five, or none of them: never three of one and five of the other (Jed, Dec 30).
  const five = Math.max(0, ...parts.map((part) => part.infos.find((info) => info.kind === "results")?.pairs.length ?? 0));
  const boxed = parts.flatMap((part) => part.infos).some((info) => info.table || info.pairs.length || info.lines.length > 1);
  const both = named && parts.length > 1;
  return (
    22 + 18 * (Math.max(1, five) + ((named && boxed) || both ? 1 : 0) + (parts.some((part) => part.infos.some((info) => info.table?.cols.length)) ? 1 : 0))
  );
};

/** Shows a box of team info whole, over what's beside it, or puts it back. Straight to the DOM, like opening a player. */
function showAll(event: MouseEvent<HTMLElement>) {
  const box = event.currentTarget.closest<HTMLElement>("[data-yb]");
  if (!box) return;
  const all = box.toggleAttribute("data-all-open");
  // From its own top, or as far up as it takes to stay on the page.
  if (all) box.style.setProperty("--up", `${Math.min(0, (box.offsetParent?.clientHeight ?? 0) - box.offsetTop - box.scrollHeight - 4)}px`);
}

/** One team's players, over the whole board, so each is a direct child of the element a drag listens on. */
function TeamLayer({
  team,
  style,
  saved,
  onDraft,
  onOrder,
  children,
}: {
  team: LiveTeam;
  style: CSSProperties;
  saved: Group[];
  onDraft: (groups: Group[] | null) => void;
  onOrder?: (done: readonly Section[]) => void;
  children: React.ReactNode;
}) {
  const layer = useRef<HTMLDivElement | null>(null);
  const said = useMoves(layer, saved, onDraft, onOrder);
  return (
    <div
      ref={layer}
      data-layer
      data-side={team.side}
      data-cols={1}
      data-drag={onOrder ? "" : undefined}
      className="yb-layer"
      role="group"
      aria-label={fullName(team)}
      style={style}
    >
      {children}
      {onOrder ? <p ref={said} role="status" className="sr-only" /> : null}
    </div>
  );
}

function useMoves(
  layer: RefObject<HTMLDivElement | null>,
  saved: Group[],
  onDraft: (groups: Group[] | null) => void,
  onOrder?: (done: readonly Section[]) => void,
) {
  /** Where each move is said for a screen reader. */
  const said = useRef<HTMLParagraphElement | null>(null);
  const live = useRef<Section[] | null>(null);
  const change = (next: Section[] | null) => {
    live.current = next;
    flushSync(() => onDraft(next as Group[] | null));
  };
  const find = (id: string) => {
    const now = live.current ?? saved;
    const section = now.find((s) => s.players.some((p) => p.id === id));
    return section ? { now, section, index: section.players.findIndex((p) => p.id === id) } : null;
  };
  const spotOf = (now: readonly Section[], target: DropTarget) => {
    if (target.kind === "band") return { section: target.key, index: 0 };
    const section = now.find((s) => s.players.some((p) => p.id === target.key));
    return { section: section?.key ?? "", index: section?.players.findIndex((p) => p.id === target.key) ?? 0 };
  };
  useDrag(layer, Boolean(onOrder), {
    start: () => change(saved),
    over: (id, target) => {
      const at = find(id);
      if (at) change(moved(at.now, id, spotOf(at.now, target)));
    },
    step: (id, by) => {
      const at = find(id);
      if (!at) return;
      const inside = at.index + by;
      if (inside >= 0 && inside < at.section.players.length) return change(moved(at.now, id, { section: at.section.key, index: inside }));
      const next = at.now[at.now.indexOf(at.section) + by];
      if (next) change(moved(at.now, id, { section: next.key, index: by > 0 ? 0 : Infinity }));
    },
    end: (_, keep) => {
      const done = live.current;
      live.current = null;
      flushSync(() => {
        if (keep && done && done !== saved) onOrder?.(done);
        onDraft(null);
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
  return said;
}

function TeamBar({ item, ...rest }: { item: Extract<Item, { is: "team" }>; style: CSSProperties }) {
  const { team, shows, unit } = item;
  const league = team.numbers.find((n) => n.label === "League")?.value;
  const next = shows.includes("next") ? nextGames(team) : [];
  const games = next.map((game, i) => (
    <span key={game}>
      {i ? " then " : "Next: "}
      {game}
      {i < next.length - 1 ? "," : ""}
    </span>
  ));
  return (
    <header {...rest} className="yb-team" aria-label={fullName(team)}>
      <h2>
        {team.school || team.mascot}
        {unit ? ` ${unit}` : ""}
      </h2>
      {team.record ? <b>{team.record}</b> : null}
      {league && shows.includes("league") ? <span>{league} league</span> : null}
      {shows.includes("streak") && team.streak ? <span>{team.streak}</span> : null}
      <p>
        {shows.includes("coach") && team.coach ? <span>{team.coach}</span> : null}
        {games.length === 0 ? null : team.results.length ? (
          <button type="button" data-schedule={team.side} aria-expanded="false" className="yb-nexts">
            {games}
          </button>
        ) : (
          <span className="yb-nexts">{games}</span>
        )}
      </p>
    </header>
  );
}
