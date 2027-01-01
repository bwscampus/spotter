import type { CSSProperties } from "react";
import { fullName, leadColumns, type LivePlayer, type LiveTeam } from "@/lib/live/board";
import { rowsFor, sheetName, type Sheet, type SheetCell, type SheetFont } from "@/lib/live/sheet";
import { sameStat, templateStats, type BoardTemplate } from "@/lib/live/template";
import type { LiveStory } from "@/lib/storylines/types";
import { cn } from "@/lib/utils";
import { CloseTile, NewestTag, NoPlayers, OpenFaceShell, RestFace, StatCells, Tile } from "../parts";
import { SheetStories } from "./SheetStories";
import { SHEET_FONTS } from "./sheetFonts";

// =============================================================================
// An uploaded sheet with a row per player, drawn as itself (Jed, Dec 7; the
// approved mockup is /dev/styleguide/sheet-board): its cells in its order and
// widths, its typefaces and rules, its storylines box under the players. Only
// the colors are the team's. Saying a name grows that row in place (flex-grow
// by CSS on data-open, as NumberRows does), so no React render runs
// (TECH_RULES 1) and nothing animates (2).
//
// On paper the sheet's blank columns are blank, to mark by hand; on screen
// they hold season stats.
// =============================================================================

const MAX_STAT_COLUMNS = 4;

/** The longest sound-it-out last name that fits a row on one line. */
/** TUNING, in letters: a surname longer than this may need two lines. */
const TWO_LINES = 15;
const LONG_NAME = 13;

const face = (font: SheetFont): CSSProperties => ({ fontFamily: SHEET_FONTS[font] });

export function SheetRows({
  team,
  players,
  template,
  sheet,
  paper,
  stories,
}: {
  team: LiveTeam;
  players: LivePlayer[];
  template: BoardTemplate;
  sheet: Sheet;
  paper: boolean;
  stories: readonly LiveStory[];
}) {
  const { columns, cells } = rowsFor(sheet, players.length);
  const hasStats = cells.some((c) => c.kind === "stats");
  const blank = paper && sheet.blanks.length > 0;
  const own = template.stats.slice(0, MAX_STAT_COLUMNS);
  // On paper, the sheet's own stats and then its blank columns.
  const filled = blank || own.length ? own : leadColumns(players, sheet.blanks.length || 3);
  const labels = blank ? [...filled, ...sheet.blanks.filter((label) => !filled.includes(label))] : filled;
  const grid: CSSProperties = { gridTemplateColumns: cells.map((c) => `minmax(0,${c.width}fr)`).join(" ") };
  const perColumn = Math.ceil(players.length / columns);
  const statsAt = cells.findIndex((c) => c.kind === "stats");
  const look: Look = { template, sheet, cells, labels, filled, blank, heavy: template.lines === "heavy" };
  return (
    <section className="flex min-h-0 flex-col text-ink" aria-label={fullName(team)}>
      <div className="relative shrink-0">
        <h2
          className={cn("pb-0.5 pl-1 text-[26px] leading-tight", sheet.fonts.title === "archivo-black" ? "font-normal" : "font-bold")}
          style={{ ...face(sheet.fonts.title), paddingRight: hasStats ? `${(cells[statsAt].width / total(cells)) * 100}%` : undefined }}
        >
          {fullName(team)}
        </h2>
        {hasStats ? (
          <div className="absolute inset-x-0 bottom-0 grid" style={grid}>
            <span
              className="grid items-end text-center text-[14px] leading-tight"
              style={{ gridColumn: statsAt + 1, gridTemplateColumns: `repeat(${labels.length || 1},minmax(0,1fr))` }}
            >
              {labels.map((label) => (
                <span key={label} className="[overflow-wrap:anywhere]">
                  {label}
                </span>
              ))}
            </span>
          </div>
        ) : null}
      </div>
      {players.length ? (
        <div
          className={cn("grid min-h-0 flex-1", template.density === "tight" ? "gap-x-1" : "gap-x-2")}
          style={{ gridTemplateColumns: `repeat(${columns},minmax(0,1fr))` }}
        >
          {Array.from({ length: columns }, (_, c) => (
            <ol key={c} className={cn("flex min-h-0 flex-col border-t border-ink bg-surface", look.heavy && "border-t-[3px]")}>
              {players.slice(c * perColumn, (c + 1) * perColumn).map((p) => (
                <Tile
                  key={p.id}
                  as="li"
                  team={team}
                  player={p}
                  // The newest outline is drawn over the cells, which would otherwise cover it.
                  className="relative flex min-h-0 grow basis-0 outline-none! after:pointer-events-none after:absolute after:inset-0 after:border-signal data-[newest]:after:border-4 data-[open]:grow-[3.2]"
                >
                  <RestFace player={p} className="grid w-full min-w-0 text-left hover:bg-page" style={grid}>
                    {cells.map((cell, i) => (
                      <Cell key={cell.kind} cell={cell} first={i === 0} team={team} player={p} look={look} open={false} />
                    ))}
                  </RestFace>
                  <OpenFaceShell player={p} className="grid w-full min-w-0 grid-rows-[minmax(0,1fr)_auto]" style={{ ...grid, background: team.tint }}>
                    {cells.map((cell, i) => (
                      <Cell key={cell.kind} cell={cell} first={i === 0} team={team} player={p} look={look} open />
                    ))}
                    <OpenStrip team={team} player={p} look={look} />
                  </OpenFaceShell>
                </Tile>
              ))}
            </ol>
          ))}
        </div>
      ) : (
        <NoPlayers team={team} />
      )}
      {sheet.stories === "bottom" ? <SheetStories team={team} stories={stories} sheet={sheet} /> : null}
    </section>
  );
}

type Look = { template: BoardTemplate; sheet: Sheet; cells: SheetCell[]; labels: string[]; filled: string[]; blank: boolean; heavy: boolean };

const total = (cells: readonly SheetCell[]) => cells.reduce((n, c) => n + c.width, 0);

/** An open row's bottom line: the rest of the player's stats, the newest tag and the ×. */
function OpenStrip({ team, player, look }: { team: LiveTeam; player: LivePlayer; look: Look }) {
  const shown = look.cells.some((c) => c.kind === "stats") ? look.filled : [];
  const rest = [...player.lead, ...player.more].filter((s) => !shown.some((label) => sameStat(label, s.label)));
  return (
    <div
      className="flex h-9 min-w-0 items-center gap-2 border-b border-ink pl-2"
      // The number's cell runs the row's whole height, so the strip starts after it.
      style={{ gridColumn: look.cells[0].kind === "number" ? "2 / -1" : "1 / -1", gridRow: 2 }}
    >
      <StatCells stats={rest} className="h-[1.25em] min-w-0 flex-1 overflow-hidden" />
      <NewestTag team={team} />
      <CloseTile player={player} className="my-0 self-center" />
    </div>
  );
}

function Cell({ cell, first, team, player, look, open }: { cell: SheetCell; first: boolean; team: LiveTeam; player: LivePlayer; look: Look; open: boolean }) {
  const { sheet, heavy } = look;
  const name = sheetName(player, sheet.sounds);
  const ruled = cn("min-h-0 min-w-0 overflow-hidden border-b border-l border-ink", heavy && "border-b-[3px] border-l-[3px]");
  switch (cell.kind) {
    case "number":
      return (
        <span
          className={cn(
            ruled,
            "grid place-items-center leading-none tabular-nums",
            sheet.fonts.number === "archivo-black" ? "font-normal" : "font-bold",
            open && first && "row-span-2",
          )}
          style={{
            ...face(sheet.fonts.number),
            fontSize: open ? "38px" : "28px",
            ...(sheet.fill ? { background: team.color, color: team.onColor } : { color: team.textColor }),
          }}
        >
          {player.jersey}
        </span>
      );
    case "name": {
      // A long sound-it-out name takes both lines at a hyphen; the notes cell has the real one.
      const wraps = !open && name.respelled && name.last.length > LONG_NAME;
      return (
        <span className={cn(ruled, "[container-type:size] font-bold", !wraps && "whitespace-nowrap")} style={face(sheet.fonts.name)}>
          {/* Two lines, or one when the rows are short (tiles open, a long roster). */}
          <span className="flex h-full flex-col justify-center pl-1 [@container_(max-height:33px)]:flex-row [@container_(max-height:33px)]:items-center [@container_(max-height:33px)]:justify-start [@container_(max-height:33px)]:gap-1">
            {/* The longest surnames take the first name's line too; it's on the open row. */}
            {wraps || (!open && name.last.length > TWO_LINES) ? null : (
              <span className="text-body leading-[16px] font-medium [@container_(max-height:33px)]:hidden">{name.first}</span>
            )}
            <span
              className={cn(
                wraps && "leading-[17px] [@container_(max-height:33px)]:text-[13px]! [@container_(max-height:33px)]:leading-[14px]",
                open ? "leading-tight" : !wraps && (name.last.length > TWO_LINES ? "leading-[1.1]" : "leading-[19px]"),
                !wraps && "[overflow-wrap:anywhere] whitespace-normal",
              )}
              style={{ fontSize: wraps ? "18px" : fitted(name.last, open ? 28 : 20) }}
            >
              {name.last}
            </span>
          </span>
        </span>
      );
    }
    case "notes":
      return (
        // Whole notes only: one there's no height for wraps into a hidden second column, and is on the open row.
        <span
          className={cn(
            ruled,
            "flex flex-col flex-wrap content-start gap-x-3 border-r px-1 pt-0.5 before:h-0 before:w-full before:shrink-0 [&>span]:w-full [&>span]:shrink-0",
            heavy && "border-r-[3px]",
          )}
          style={face(sheet.fonts.notes)}
        >
          {name.respelled ? (
            <span className={cn("block pb-px font-bold", open ? "text-body leading-[17px]" : "text-[14px] leading-[15px]")}>
              {player.first} {player.last}
            </span>
          ) : null}
          {(open ? player.facts : name.respelled ? [] : player.facts.slice(0, 1)).map((fact, i) => (
            <span
              key={i}
              data-check={open ? "fact" : undefined}
              className={cn("block pb-px", open ? "text-body leading-[17px]" : "text-[14px] leading-[15px]")}
            >
              {fact}
            </span>
          ))}
        </span>
      );
    case "stats": {
      const stats = templateStats(player, look.filled);
      return (
        <span className="grid min-h-0 min-w-0 border-b border-ink" style={{ gridTemplateColumns: `repeat(${look.labels.length || 1},minmax(0,1fr))` }}>
          {look.labels.map((label, i) => (
            <span
              key={label}
              data-check={open && stats[i] ? "stat" : undefined}
              className={cn(
                "grid place-items-center overflow-hidden font-medium tabular-nums",
                (i > 0 || look.blank) && "border-l border-ink",
                open ? "text-[20px]" : "text-body",
              )}
            >
              {stats[i]?.value ?? ""}
              {open && stats[i] ? <dt hidden>{label}</dt> : null}
            </span>
          ))}
        </span>
      );
    }
    default:
      return (
        <span className={cn(ruled, "flex items-end justify-center pb-0.5 text-body leading-tight font-bold whitespace-nowrap")} style={face(sheet.fonts.name)}>
          {cell.kind === "grade" ? shortGrade(player.grade) : player[cell.kind]}
        </span>
      );
  }
}

/** As large as its cell's width allows (the name cell is a size container): a long name is smaller, never cut (Jed, Dec 30). */
function fitted(text: string, max: number): string {
  return `clamp(13px, calc((100cqw - 10px) / ${(Math.max(text.length, 1) * 0.7).toFixed(2)}), ${max}px)`;
}

const GRADES: Record<string, string> = { "9": "Fr.", "10": "So.", "11": "Jr.", "12": "Sr." };
const shortGrade = (grade: string) => GRADES[grade.trim()] ?? grade;
