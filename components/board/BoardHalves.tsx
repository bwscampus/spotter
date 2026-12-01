import { teamColor, teamFill } from "@/lib/board/teamColor";
import type { BoardLayout, BoardPlayer, BoardTeam, Seat, Side } from "@/lib/board/types";
import { LBox, LPop, type RestOrder } from "./LBox";

// =============================================================================
// Every box on the board, drawn once. Football draws both of its layers (each
// team with the ball) and the writer shows one of them; every other sport has
// one layer. The corner stack holds a hidden pop-up for each football player,
// for the names that aren't on the units showing.
// =============================================================================

interface Shared {
  players: ReadonlyMap<string, BoardPlayer>;
  teams: Record<Side, BoardTeam>;
  starters: ReadonlySet<string>;
  seat: Seat;
  order: RestOrder;
  onPick: (key: string) => void;
  onClose: () => void;
}

/** A small football, so "has the ball" is a picture as well as a word. */
function Ball() {
  return (
    <span className="inline-flex items-center gap-[.3em] bg-white px-[.4em] py-[.15em] font-sb-mono text-[1em] leading-none font-bold text-sb-board">
      <svg width="18" height="12" viewBox="0 0 30 18" aria-hidden="true">
        <ellipse cx="15" cy="9" rx="14" ry="8" fill="var(--color-sb-ink)" />
        <path d="M10 9h10M13 6.5v5M15 6.5v5M17 6.5v5" stroke="var(--color-sb-paper)" strokeWidth="1.5" />
      </svg>
      BALL
    </span>
  );
}

export function BoardHalves({ layout, ...shared }: Shared & { layout: BoardLayout }) {
  const { players, teams, starters, seat, order, onPick, onClose } = shared;
  return (
    <>
      {layout.layers.map((layer) => (
        // The writer hides every layer but the one whose team has the ball.
        <div
          key={layer.poss}
          data-layer={layer.poss}
          className={`flex h-full min-h-0 min-w-0 gap-[.5em] ${layout.direction === "column" ? "flex-col" : "flex-row"}`}
        >
          {layer.halves.map((half) => {
            const team = teams[half.side];
            return (
              <section
                key={`${half.side}-${half.label}`}
                aria-label={`${team.name} ${half.label.toLowerCase()}`}
                className={`flex min-w-0 flex-col border-[.12em] ${layout.direction === "row" ? "flex-1" : ""}`}
                style={{ borderColor: teamColor(team) }}
              >
                <div className="flex flex-none items-center gap-[.7em] px-[.6em] py-[.22em]" style={teamFill(team)}>
                  <span className="font-sb-cond text-[1.05em] font-bold tracking-[.03em] whitespace-nowrap">
                    {team.name.toUpperCase()} · {half.label}
                  </span>
                  {half.ball && <Ball />}
                </div>
                {half.grids.map((grid, gridIndex) => (
                  <div
                    key={gridIndex}
                    className="grid items-stretch gap-[.3em] px-[.3em] pt-[.3em]"
                    style={{ gridTemplateColumns: `repeat(${grid.cols}, minmax(0, 1fr))` }}
                  >
                    {grid.cells.map((cell) => {
                      const player = players.get(cell.key);
                      if (!player) return null;
                      return (
                        <div key={cell.key} className="min-w-0" style={{ gridRow: cell.row ?? "auto", gridColumn: cell.col ?? "auto" }}>
                          <LBox
                            player={player}
                            team={team}
                            starter={starters.has(cell.key)}
                            seat={seat}
                            dir={cell.dir}
                            order={order}
                            showPos={grid.showPos}
                            onPick={onPick}
                            onClose={onClose}
                          />
                        </div>
                      );
                    })}
                  </div>
                ))}
                {half.bench.length > 0 && (
                  <div className="flex flex-wrap items-center gap-[.3em] p-[.3em]">
                    <span className="mr-[.2em] font-sb-cond text-[1em] font-bold tracking-[.04em] text-sb-board-2">{half.benchLabel}</span>
                    {half.bench.map((chip) => {
                      const player = players.get(chip.key);
                      if (!player) return null;
                      return (
                        <LBox
                          key={`${chip.key}-${chip.role}`}
                          chip
                          role={chip.role}
                          player={player}
                          team={team}
                          starter={starters.has(chip.key)}
                          seat={seat}
                          dir={chip.dir}
                          order={order}
                          onPick={onPick}
                          onClose={onClose}
                        />
                      );
                    })}
                  </div>
                )}
              </section>
            );
          })}
        </div>
      ))}

      {/* The corner stack: the first two players named who aren't on the units showing (lib/board/flip.ts). */}
      {layout.canFlip && (
        <div aria-label="Named, not on the field showing" className="pointer-events-none absolute top-[.5em] right-[.5em] z-[150] flex flex-col items-end gap-[.4em]">
          {[...players.values()].map((player) => (
            <div key={player.key} className="pointer-events-auto contents">
              <LPop player={player} team={teams[player.side]} starter={starters.has(player.key)} seat={seat} onClose={onClose} />
            </div>
          ))}
        </div>
      )}
    </>
  );
}
