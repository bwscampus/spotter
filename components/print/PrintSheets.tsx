"use client";

import { useLayoutEffect, useRef } from "react";
import { boardFor } from "@/components/live/layouts";
import { fullName, type LiveTeam } from "@/lib/live/board";
import { mineFor } from "@/lib/live/layouts";
import { isFlipped } from "@/lib/live/prep/order";
import { asLeft, BOARD_PAPER, layoutSheets, PARTNER_PAPER, partnerColumns, type PrintGame, type PrintKind } from "@/lib/print/sheets";
import { cn } from "@/lib/utils";
import { BoardPages } from "./BoardPages";
import { Footer, FooterShown, GameLine, INK, LAID_OUT, RULE, Sheet, SLATE } from "./Sheet";

// =============================================================================
// The printed pages (SPEC, Print and Sharing; Jed, Dec 22), drawn at their real
// size in inches: the built-in board (BoardPages), an uploaded board as its own
// design, or the partner sheet, both rosters and their pinned storylines on one
// page. Paper is always light, even in Night booth.
// =============================================================================

function TeamBand({ team }: { team: LiveTeam }) {
  return (
    <header className="flex items-end justify-between gap-[1em] rounded-[0.35em] px-[0.9em] py-[0.6em]" style={{ background: team.color, color: team.onColor }}>
      <div className="min-w-0">
        <h2 className="text-[1.75em] leading-[1.05] font-semibold tracking-[-0.01em]">{fullName(team)}</h2>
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
    <Sheet
      width={PARTNER_PAPER.width}
      height={PARTNER_PAPER.height}
      max={13}
      min={5}
      fitKey={`partner-${game.away.id}-${game.home.id}`}
      top={<GameLine game={game} />}
    >
      <div className="grid grid-cols-2 gap-[0.3in]">
        {partnerColumns(game).map(({ team, players, stories }) => (
          <div key={team.side} data-print-team={team.side} className="min-w-0">
            <TeamBand team={team} />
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
                <ul
                  data-columns={players.length > LONG_ROSTER ? "li" : undefined}
                  className={cn("mt-[0.3em] space-y-[0.4em]", players.length > LONG_ROSTER && "columns-2 gap-x-[0.15in]")}
                >
                  {stories.map((story, i) => (
                    <li key={i} className="break-inside-avoid border-l-[0.2em] pl-[0.5em] leading-[1.3]" style={{ borderColor: team.color }}>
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
 * The board the announcer uploaded, drawn by the live board's own component at
 * rest (no tile open), laid out at a laptop's width and scaled to the paper.
 * Football prints one sheet per possession.
 */
function LayoutPages({ game }: { game: PrintGame }) {
  const paper = BOARD_PAPER;
  const entry = game.layout ? boardFor(game.sport, game.layout, game.boards, { paper: true }) : null;
  const room = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    if (entry?.arrange)
      for (const board of room.current?.closest("[data-print-pages]")?.querySelectorAll<HTMLElement>("[data-paper]") ?? []) entry.arrange(board);
  }, [entry]);
  if (!entry) return null;
  const { Board } = entry;
  const widthPx = (paper.width - LAYOUT_ROOM_IN.across) * 96;
  const heightPx = (paper.height - LAYOUT_ROOM_IN.down) * 96;
  const scale = widthPx / LAYOUT_WIDTH_PX;
  return layoutSheets(game).map((teams, i) => (
    <section
      key={i}
      data-sheet
      className="relative flex shrink-0 flex-col overflow-hidden bg-white [break-inside:avoid] [contain:size_layout_paint] [print-color-adjust:exact] [-webkit-print-color-adjust:exact]"
      style={{ width: `${paper.width}in`, height: `${paper.height}in`, padding: "0.4in 0.4in 0.3in", color: INK }}
    >
      <div className="flex h-[0.3in] items-baseline justify-between gap-6 text-[9pt]" style={{ color: SLATE }}>
        <GameLine game={game} />
      </div>
      <div ref={i === 0 ? room : undefined} className="relative overflow-hidden" style={{ width: `${widthPx}px`, height: `${heightPx}px` }}>
        <div
          data-paper
          data-live-board
          className="absolute top-0 left-0 flex origin-top-left flex-col"
          style={{ width: `${LAYOUT_WIDTH_PX}px`, height: `${heightPx / scale}px`, zoom: scale * LAID_OUT, transform: `scale(${1 / LAID_OUT})` }}
        >
          <Board away={teams.away} home={teams.home} stories={game.stories} orders={game.orders} flip={isFlipped(game.orders)} />
        </div>
      </div>
      <p className="mt-auto h-[0.25in] pt-[0.1in] text-right text-[7.5pt]" style={{ color: SLATE }}>
        <Footer />
      </p>
    </section>
  ));
}

/** The pages for what's being printed, in order. */
export function PrintSheets({ game: saved, kind, footer = true }: { game: PrintGame; kind: PrintKind; footer?: boolean }) {
  const game = asLeft(saved);
  return (
    <FooterShown value={footer}>
      {kind === "partner" ? <PartnerPage game={game} /> : mineFor(game.layout, game.boards) ? <LayoutPages game={game} /> : <BoardPages game={game} />}
    </FooterShown>
  );
}

/** The paper the pages are, for the print window's @page rule. */
export const pageSize = (kind: PrintKind): { width: number; height: number } => (kind === "partner" ? PARTNER_PAPER : BOARD_PAPER);
