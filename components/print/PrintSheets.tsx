"use client";

import { createContext, use, useLayoutEffect, useRef, type ReactNode } from "react";
import { boardFor } from "@/components/live/layouts";
import { fullName, type LivePlayer, type LiveStat, type LiveTeam } from "@/lib/live/board";
import { cn } from "@/lib/utils";
import {
  boardSheets,
  layoutSheets,
  PAPER,
  PARTNER_PAPER,
  partnerColumns,
  PRINT_FOOTER,
  unitLabel,
  type BoardBlock,
  type PaperSize,
  type PrintGame,
  type PrintKind,
} from "@/lib/print/sheets";

// =============================================================================
// The printed pages (SPEC, Print and Sharing; Jed, Dec 6), drawn at their real
// size in inches. The board is a classic spotting board: each team under a band
// in its color, every player's box showing at once. The partner sheet is both
// rosters and their pinned storylines on one page. Paper is always light, even
// in Night booth, and every page carries the footer line.
//
// A page that holds more than fits shrinks its type, a quarter point at a
// time, down to MIN_PT (and starts big, so a short roster fills the page); the player boxes reflow into more columns as it does.
// =============================================================================

/**
 * Paper colors, fixed: a printout never follows the screen's theme (Night booth), so these
 * stay hex rather than the --sc-* tokens (docs/DECISIONS.md, Dec 6).
 */
const INK = "#15191f";
const SLATE = "#5a6370";
const RULE = "#cfd4db";

const MIN_PT = 5.5;

/** Shrinks a page's type until its content fits its box, from `max` points. The size it settles on is left in data-fit-pt. */
export function fitType(box: HTMLElement, max: number) {
  let pt = max;
  box.style.fontSize = `${pt}pt`;
  while (box.scrollHeight > box.clientHeight + 1 && pt > MIN_PT) {
    pt -= 0.25;
    box.style.fontSize = `${pt}pt`;
  }
  box.dataset.fitPt = String(pt);
}

function Sheet({
  width,
  height,
  max,
  fitKey,
  top,
  children,
}: {
  width: number;
  height: number;
  max: number;
  fitKey: unknown;
  top: ReactNode;
  children: ReactNode;
}) {
  const content = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const box = content.current;
    if (!box) return;
    fitType(box, max);
    // Albert Sans may land after the first measure.
    let live = true;
    void document.fonts?.ready.then(() => live && fitType(box, max));
    return () => {
      live = false;
    };
  }, [max, fitKey]);
  return (
    <section
      data-sheet
      className="relative flex shrink-0 flex-col overflow-hidden bg-white [print-color-adjust:exact] [-webkit-print-color-adjust:exact]"
      style={{ width: `${width}in`, height: `${height}in`, padding: "0.4in 0.4in 0.3in", color: INK }}
    >
      <div className="flex items-baseline justify-between gap-6 pb-[0.12in] text-[9pt]" style={{ color: SLATE }}>
        {top}
      </div>
      <div ref={content} data-sheet-content className="min-h-0 flex-1 overflow-hidden leading-[1.25]">
        {children}
      </div>
      <p className="pt-[0.1in] text-right text-[7.5pt]" style={{ color: SLATE }}>
        <Footer />
      </p>
    </section>
  );
}

function GameLine({ game }: { game: PrintGame }) {
  return (
    <>
      <span className="font-semibold" style={{ color: INK }}>
        {game.matchup}
      </span>
      <span>{game.when}</span>
    </>
  );
}

// -----------------------------------------------------------------------------
// The board
// -----------------------------------------------------------------------------

function TeamBand({ team, unit }: { team: LiveTeam; unit: string | null }) {
  return (
    <header className="flex items-end justify-between gap-[1em] rounded-[0.35em] px-[0.9em] py-[0.6em]" style={{ background: team.color, color: team.onColor }}>
      <div className="min-w-0">
        <h2 className="text-[1.75em] leading-[1.05] font-semibold tracking-[-0.01em]">
          {fullName(team)}
          {unit ? <span className="font-normal opacity-80"> {unit}</span> : null}
        </h2>
        {team.coach ? <p className="mt-[0.2em] opacity-85">{team.coach}</p> : null}
      </div>
      {team.record ? (
        <p className="shrink-0 text-right tabular-nums">
          <span className="text-[1.75em] leading-none font-semibold">{team.record}</span>
          {team.streak ? <span className="ml-[0.5em] opacity-85">{team.streak}</span> : null}
        </p>
      ) : null}
    </header>
  );
}

function Stats({ stats }: { stats: readonly LiveStat[] }) {
  if (stats.length === 0) return null;
  return (
    <dl className="mt-[0.45em] grid grid-cols-4 gap-x-[0.5em] gap-y-[0.25em] tabular-nums">
      {stats.map((stat, i) => (
        <div key={`${i}-${stat.label}`} className="min-w-0">
          <dt className="truncate text-[0.72em]" style={{ color: SLATE }}>
            {stat.label}
          </dt>
          <dd className="font-semibold">{stat.value}</dd>
        </div>
      ))}
    </dl>
  );
}

function PlayerBox({ player, team, stories }: { player: LivePlayer; team: LiveTeam; stories: string[] }) {
  const about = [player.grade, player.height].filter(Boolean).join(", ");
  return (
    <article
      data-print-player
      className="break-inside-avoid rounded-[0.3em] border px-[0.6em] pt-[0.45em] pb-[0.55em]"
      style={{ borderColor: RULE, borderTop: `0.28em solid ${team.color}` }}
    >
      <div className="flex items-start gap-[0.55em]">
        <span className="min-w-[1.6em] text-[1.9em] leading-[0.95] font-bold tabular-nums" style={{ color: team.textColor }}>
          {player.jersey}
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-[1.15em] leading-[1.1] font-semibold">{player.last}</p>
          <p className="leading-[1.15]">{player.first}</p>
        </div>
        <div className="shrink-0 text-right leading-[1.2]">
          <p className="font-semibold">{player.position}</p>
          {about ? <p style={{ color: SLATE }}>{about}</p> : null}
        </div>
      </div>
      <Stats stats={[...player.lead, ...player.more].slice(0, 8)} />
      {stories.map((story, i) => (
        <p key={i} className="mt-[0.45em] border-l-[0.2em] pl-[0.45em] text-[0.92em] leading-[1.25]" style={{ borderColor: team.color }}>
          {story}
        </p>
      ))}
    </article>
  );
}

function TeamBlock({ block }: { block: BoardBlock }) {
  const { team } = block;
  return (
    <div data-print-team={team.side} className="min-w-0">
      <TeamBand team={team} unit={unitLabel(block.unit)} />
      {team.numbers.length > 0 || block.teamStories.length > 0 ? (
        <div className="mt-[0.5em] flex flex-wrap items-baseline gap-x-[1.4em] gap-y-[0.3em] px-[0.2em]">
          {team.numbers.map((stat, i) => (
            <span key={`number-${i}`} className="tabular-nums">
              <span style={{ color: SLATE }}>{stat.label}</span> <span className="font-semibold">{stat.value}</span>
            </span>
          ))}
          {block.teamStories.map((story, i) => (
            <span key={`story-${i}`} className="border-l-[0.2em] pl-[0.45em]" style={{ borderColor: team.color }}>
              {story}
            </span>
          ))}
        </div>
      ) : null}
      <div className="mt-[0.6em] grid gap-[0.45em]" style={{ gridTemplateColumns: "repeat(auto-fill, minmax(15.5em, 1fr))" }}>
        {block.players.map((player) => (
          <PlayerBox key={player.id} player={player} team={team} stories={block.playerStories[player.id] ?? []} />
        ))}
      </div>
    </div>
  );
}

function BoardPages({ game, size }: { game: PrintGame; size: PaperSize }) {
  const paper = PAPER[size];
  return boardSheets(game, size).map((sheet, i) => (
    <Sheet
      key={`${size}-${i}`}
      width={paper.width}
      height={paper.height}
      max={size === "tabloid" ? 16 : 14}
      fitKey={`${size}-${i}-${game.away.id}-${game.home.id}`}
      top={<GameLine game={game} />}
    >
      <div className="grid gap-[0.3in]" style={{ gridTemplateColumns: `repeat(${sheet.blocks.length}, minmax(0, 1fr))` }}>
        {sheet.blocks.map((block) => (
          <TeamBlock key={`${block.team.side}-${block.unit}`} block={block} />
        ))}
      </div>
    </Sheet>
  ));
}

// -----------------------------------------------------------------------------
// The partner sheet
// -----------------------------------------------------------------------------

/** Past this many players, a team's partner-sheet list runs in two columns. */
const LONG_ROSTER = 40;

/** A list cut into `parts` runs of near-equal length, in order. */
function halves<T>(list: readonly T[], parts: number): T[][] {
  const size = Math.ceil(list.length / parts);
  return Array.from({ length: parts }, (_, i) => list.slice(i * size, (i + 1) * size));
}

function PartnerPage({ game }: { game: PrintGame }) {
  return (
    <Sheet width={PARTNER_PAPER.width} height={PARTNER_PAPER.height} max={13} fitKey={`partner-${game.away.id}-${game.home.id}`} top={<GameLine game={game} />}>
      <div className="grid grid-cols-2 gap-[0.3in]">
        {partnerColumns(game).map(({ team, players, stories }) => (
          <div key={team.side} data-print-team={team.side} className="min-w-0">
            <TeamBand team={team} unit={null} />
            {/* A long roster (a big football team) runs in two lists side by side, so it stays on one readable page. */}
            <div className={cn("mt-[0.5em] grid gap-x-[0.15in]", players.length > LONG_ROSTER ? "grid-cols-2" : "grid-cols-1")}>
              {halves(players, players.length > LONG_ROSTER ? 2 : 1).map((part, i) => (
                <table key={i} className="w-full self-start border-collapse tabular-nums">
                  <tbody>
                    {part.map((player) => (
                      <tr key={player.id} className="border-b" style={{ borderColor: RULE }}>
                        <td className="w-[2.6em] py-[0.22em] pr-[0.5em] text-right font-bold" style={{ color: team.textColor }}>
                          {player.jersey}
                        </td>
                        <td className="py-[0.22em]">
                          <span className="font-semibold">{player.last}</span>, {player.first}
                        </td>
                        <td className="py-[0.22em] pl-[0.5em] text-right">{player.position}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              ))}
            </div>
            {stories.length > 0 ? (
              <>
                <h3 className="mt-[1em] text-[1.1em] font-semibold">Storylines</h3>
                <ul className="mt-[0.3em] space-y-[0.4em]">
                  {stories.map((story, i) => (
                    <li key={i} className="border-l-[0.2em] pl-[0.5em] leading-[1.3]" style={{ borderColor: team.color }}>
                      {story}
                    </li>
                  ))}
                </ul>
              </>
            ) : null}
          </div>
        ))}
      </div>
    </Sheet>
  );
}

// -----------------------------------------------------------------------------
// The announcer's own board
// -----------------------------------------------------------------------------

/** The width the live board is laid out at on paper, as on a laptop; the page then scales it to the paper. */
const LAYOUT_WIDTH_PX = 1440;
/** The page's room for the board: the paper less its margins, the game line and the footer. */
const LAYOUT_ROOM_IN = { across: 0.8, down: 1.25 };

/**
 * The layout the announcer picked, drawn by the live board's own component at
 * rest (no tile open), laid out at a laptop's width and scaled to the paper.
 * Football prints one sheet per possession.
 */
function LayoutPages({ game, size }: { game: PrintGame; size: PaperSize }) {
  const paper = PAPER[size];
  // Your own board prints with blank notes boxes to write in (Jed, Dec 6).
  const entry = game.layout ? boardFor(game.sport, game.layout, game.template, { paper: true }) : null;
  const room = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    if (entry?.arrange)
      for (const board of room.current?.closest("[data-print-pages]")?.querySelectorAll<HTMLElement>("[data-paper]") ?? []) entry.arrange(board);
  }, [entry, size]);
  if (!entry) return null;
  const { Board } = entry;
  const widthPx = (paper.width - LAYOUT_ROOM_IN.across) * 96;
  const heightPx = (paper.height - LAYOUT_ROOM_IN.down) * 96;
  const scale = widthPx / LAYOUT_WIDTH_PX;
  return layoutSheets(game).map((teams, i) => (
    <section
      key={`${size}-${i}`}
      data-sheet
      className="relative flex shrink-0 flex-col overflow-hidden bg-white [print-color-adjust:exact] [-webkit-print-color-adjust:exact]"
      style={{ width: `${paper.width}in`, height: `${paper.height}in`, padding: "0.4in 0.4in 0.3in", color: INK }}
    >
      <div className="flex h-[0.3in] items-baseline justify-between gap-6 text-[9pt]" style={{ color: SLATE }}>
        <GameLine game={game} />
      </div>
      <div ref={i === 0 ? room : undefined} className="relative overflow-hidden" style={{ width: `${widthPx}px`, height: `${heightPx}px` }}>
        <div data-paper data-live-board className="flex flex-col" style={{ width: `${LAYOUT_WIDTH_PX}px`, height: `${heightPx / scale}px`, zoom: scale }}>
          <Board away={teams.away} home={teams.home} stories={game.stories} />
        </div>
      </div>
      <p className="mt-auto h-[0.25in] pt-[0.1in] text-right text-[7.5pt]" style={{ color: SLATE }}>
        <Footer />
      </p>
    </section>
  ));
}

/** Whether the pages carry StatCast's line: Pro and free-forever accounts may leave it off (SPEC; lib/plans.ts). */
const FooterShown = createContext(true);

/** The footer line, or its empty room: the pages keep the same size either way, so nothing refits. */
function Footer() {
  return use(FooterShown) ? PRINT_FOOTER : null;
}

/** The pages for what's being printed, in order. */
export function PrintSheets({ game, kind, size, footer = true }: { game: PrintGame; kind: PrintKind; size: PaperSize; footer?: boolean }) {
  return (
    <FooterShown value={footer}>
      <Pages game={game} kind={kind} size={size} />
    </FooterShown>
  );
}

function Pages({ game, kind, size }: { game: PrintGame; kind: PrintKind; size: PaperSize }) {
  if (kind === "partner") return <PartnerPage game={game} />;
  if (kind === "mine" && game.layout) return <LayoutPages game={game} size={size} />;
  return <BoardPages game={game} size={size} />;
}

/** The paper the pages are, for the print window's @page rule. */
export function pageSize(kind: PrintKind, size: PaperSize): { width: number; height: number } {
  return kind === "partner" ? PARTNER_PAPER : PAPER[size];
}
