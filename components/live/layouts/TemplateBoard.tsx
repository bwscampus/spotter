import type { CSSProperties } from "react";
import { byNumber, fullName, nameSize, type LivePlayer, type LiveTeam } from "@/lib/live/board";
import { footballRoles } from "@/lib/live/football";
import { stillOn } from "@/lib/live/prep/sections";
import { templateStats, type BoardTemplate } from "@/lib/live/template";
import { sheetName, type SheetFont } from "@/lib/live/sheet";
import type { LiveStory } from "@/lib/storylines/types";
import { cn } from "@/lib/utils";
import { Barrier, NoPlayers, OpenFace, RestFace, StatCells, Tile, recordLine, type BoardProps } from "../parts";
import { SheetRows } from "./SheetRows";
import { SheetStories } from "./SheetStories";
import { SHEET_FONTS } from "./sheetFonts";

// =============================================================================
// "Yours": the board learned from an announcer's own old board (SPEC, Upload
// your own template; Jed, Dec 6). One component draws every template: the
// stats each player shows, how many players sit across, their order, a notes
// box if the old board had one, and its look (lines, corners, type, spacing).
// Colors always come from the teams (Jed: "StatCast should use team colors no
// matter what"). Built only from the shared parts, and like the card grid an
// open player takes two columns and three rows by CSS alone (TECH_RULES 1, 2).
// =============================================================================

export type TemplateBoardProps = BoardProps & { template: BoardTemplate; paper?: boolean };

const UNIT_ORDER = ["offense", "defense", "special"] as const;
const UNIT_NAME: Record<(typeof UNIT_ORDER)[number], string> = { offense: "Offense", defense: "Defense", special: "Special teams" };

/** The players in the template's order. */
export function templateOrder(players: readonly LivePlayer[], order: BoardTemplate["order"]): LivePlayer[] {
  if (order === "roster") return [...players];
  if (order === "number") return [...players].sort(byNumber);
  return [...players].sort((a, b) => a.position.localeCompare(b.position) || byNumber(a, b));
}

/** Football's players by unit: each in the first unit their position names; anyone without one goes with offense. */
export function byUnit(players: readonly LivePlayer[]): Record<(typeof UNIT_ORDER)[number], LivePlayer[]> {
  const out = { offense: [] as LivePlayer[], defense: [] as LivePlayer[], special: [] as LivePlayer[] };
  for (const p of players) {
    const unit = footballRoles(p.position)[0]?.unit;
    out[unit === "defense" ? "defense" : unit === "special" ? "special" : "offense"].push(p);
  }
  return out;
}

/** A team's storylines as the board was given them, else the team's own. */
const storiesFor = (team: LiveTeam, stories: BoardProps["stories"]): readonly LiveStory[] =>
  stories?.[team.side] ?? team.storylines.map((headline, i) => ({ key: `team:${i}`, headline, playerId: null }));

export function TemplateBoard({ away, home, template, paper = false, stories, orders, flip = false }: TemplateBoardProps) {
  return (
    <div
      className={cn("grid h-full grid-cols-[minmax(0,1fr)_minmax(0,1fr)]", template.sheet?.rows ? "gap-4" : template.density === "tight" ? "gap-1" : "gap-2")}
    >
      {(flip ? [home, away] : [away, home]).map((team) => (
        <TeamSide
          key={team.side}
          team={team}
          players={stillOn(team.players, orders?.[team.side])}
          template={template}
          paper={paper}
          stories={storiesFor(team, stories)}
        />
      ))}
    </div>
  );
}

function TeamSide({
  team,
  players,
  template,
  paper,
  stories,
}: {
  team: LiveTeam;
  players: readonly LivePlayer[];
  template: BoardTemplate;
  paper: boolean;
  stories: readonly LiveStory[];
}) {
  const ordered = templateOrder(players, template.order);
  const { sheet } = template;
  if (sheet?.rows) return <SheetRows team={team} players={ordered} template={template} sheet={sheet} paper={paper} stories={stories} />;
  const groups =
    template.units && template.sport === "football"
      ? UNIT_ORDER.map((u) => ({ name: UNIT_NAME[u], players: byUnit(ordered)[u] })).filter((g) => g.players.length)
      : [{ name: null, players: ordered }];
  return (
    <section className={cn("flex min-h-0 flex-col bg-surface", frame(template))} aria-label={fullName(team)}>
      <h2
        className="flex shrink-0 flex-wrap items-baseline gap-x-2 px-2"
        style={{ background: team.color, color: team.onColor, fontFamily: font(sheet?.fonts.title) }}
      >
        <span className="text-title font-medium">{fullName(team)}</span>
        <span className="ml-auto text-body whitespace-nowrap tabular-nums">{recordLine(team)}</span>
      </h2>
      {ordered.length ? (
        groups.map((group, i) => (
          <div
            key={group.name ?? "all"}
            className="flex min-h-0 flex-col"
            style={{ flexGrow: Math.ceil(group.players.length / template.columns), flexBasis: group.name ? "2rem" : 0 }}
          >
            {group.name ? (
              <>
                {i > 0 ? <Barrier team={team} /> : null}
                <p className="shrink-0 px-2 text-body font-medium" style={{ color: team.textColor }}>
                  {group.name}
                </p>
              </>
            ) : null}
            <Grid team={team} players={group.players} template={template} paper={paper} />
          </div>
        ))
      ) : (
        <NoPlayers team={team} />
      )}
      {sheet?.stories === "bottom" ? <SheetStories team={team} stories={stories} sheet={sheet} /> : null}
    </section>
  );
}

const font = (key: SheetFont | undefined) => (key ? SHEET_FONTS[key] : undefined);

const COLS: Record<BoardTemplate["columns"], string> = {
  2: "grid-cols-[repeat(2,minmax(0,1fr))]",
  3: "grid-cols-[repeat(3,minmax(0,1fr))]",
  4: "grid-cols-[repeat(4,minmax(0,1fr))]",
  5: "grid-cols-[repeat(5,minmax(0,1fr))]",
  6: "grid-cols-[repeat(6,minmax(0,1fr))]",
};

function frame(t: BoardTemplate): string {
  return cn(t.lines === "heavy" ? "border-2 border-ink/70" : "border border-rule", t.corners === "round" && "overflow-hidden rounded-[0.5rem]");
}

function Grid({ team, players, template, paper }: { team: LiveTeam; players: LivePlayer[]; template: BoardTemplate; paper: boolean }) {
  const tight = template.density === "tight";
  return (
    <div
      className={cn(
        "grid min-h-0 flex-1 [grid-auto-flow:row_dense] [grid-auto-rows:minmax(0,1fr)]",
        COLS[template.columns],
        tight ? "gap-0.5 p-0.5" : "gap-1 p-1",
      )}
    >
      {players.map((p) => (
        <Tile key={p.id} team={team} player={p} className="flex min-h-0 min-w-0 data-[open]:col-span-2 data-[open]:row-span-3">
          <Box team={team} player={p} template={template} paper={paper} />
          <OpenFace team={team} player={p} className={template.corners === "round" ? "rounded-[0.5rem]" : undefined} />
        </Tile>
      ))}
    </div>
  );
}

const NAME_TYPE: Record<BoardTemplate["type"], string> = {
  plain: "font-medium",
  bold: "font-bold",
  condensed: "font-semibold tracking-[-0.045em]",
};

/** A big roster's boxes are short: a plain number, the surname whole under it, and no stats until the player opens. */
const SHORT = {
  badge: "[@container_(max-height:62px)]:h-4 [@container_(max-height:62px)]:min-w-4 [@container_(max-height:62px)]:text-[14px]",
  top: "[@container_(max-height:62px)]:text-[13px] [@container_(max-height:62px)]:leading-4",
  gone: "[@container_(max-height:62px)]:hidden",
};

function Box({ team, player, template, paper }: { team: LiveTeam; player: LivePlayer; template: BoardTemplate; paper: boolean }) {
  const tight = template.density === "tight";
  const { sheet } = template;
  const name = sheetName(player, sheet?.sounds ?? false);
  const stats = templateStats(player, template.stats);
  // The notes box: the player's notes on screen when there are any (left out otherwise), a blank box on paper to write in.
  const notes = template.notes === "none" ? null : paper ? "" : player.facts.length ? player.facts : null;
  return (
    <RestFace
      player={player}
      className={cn(
        "flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden bg-surface text-left hover:bg-page",
        template.lines === "heavy" ? "border-2 border-ink/70" : "border border-rule",
        template.corners === "round" && "rounded-[0.5rem]",
        tight ? "px-1 py-0.5" : "px-1.5 py-1",
        // On screen only: paper shrinks its type to the page by how tall the boxes are, which a size container hides.
        !paper && "[container-type:size]",
      )}
    >
      <span className={cn("flex min-w-0 shrink-0 items-center gap-1.5 text-body leading-tight", !paper && SHORT.top)}>
        <span
          className={cn(
            "grid h-7 min-w-7 shrink-0 place-items-center px-1 text-lead leading-none font-medium tabular-nums",
            template.corners === "round" && "rounded-[0.35rem]",
            !paper && SHORT.badge,
          )}
          style={{
            fontFamily: font(sheet?.fonts.number),
            ...(player.starter || sheet?.fill
              ? { background: team.color, color: team.onColor }
              : { color: team.textColor, boxShadow: `inset 0 0 0 2px ${team.color}` }),
          }}
        >
          {player.jersey}
        </span>
        {/* One line: a first name with no room beside the position is left out whole, and is on the open tile. */}
        <span className="flex h-[1.25em] min-w-0 flex-1 flex-row-reverse flex-wrap justify-between gap-x-1.5 overflow-hidden text-slate">
          <span>{player.position}</span>
          <span>{name.first}</span>
        </span>
      </span>
      <span className="block shrink-0 [container-type:inline-size]">
        <span
          className={cn("block leading-[1.05] [overflow-wrap:anywhere] uppercase", NAME_TYPE[template.type])}
          style={{
            fontSize: paper ? nameSize(name.last, 30, 13) : `min(${nameSize(name.last, 30, 13)}, max(13px, (100cqh - 22px) / 1.05))`,
            fontFamily: font(sheet?.fonts.name),
          }}
        >
          {name.last}
        </span>
      </span>
      {stats.length ? (
        <StatCells stats={stats} className={cn("shrink-0 gap-x-2.5 overflow-hidden", !paper && SHORT.gone, tight ? "h-[1.25em]" : "max-h-[2.5em]")} />
      ) : null}
      {notes !== null ? <NotesBox notes={notes} size={template.notes} lines={template.lines} /> : null}
    </RestFace>
  );
}

function NotesBox({ notes, size, lines }: { notes: string[] | ""; size: BoardTemplate["notes"]; lines: BoardTemplate["lines"] }) {
  const style: CSSProperties | undefined =
    notes === "" ? { backgroundImage: "repeating-linear-gradient(transparent 0 1.3em, var(--sc-rule) 1.3em calc(1.3em + 1px))" } : undefined;
  return (
    <span
      className={cn(
        // Whole lines only (as Facts does): a note that doesn't fit wraps into a hidden second column.
        "mt-1 flex flex-col flex-wrap content-start overflow-hidden text-body leading-snug before:h-0 before:w-full before:shrink-0 [&>span]:w-full [&>span]:shrink-0",
        lines === "heavy" ? "border-t-2 border-ink/50" : "border-t border-rule",
        size === "large" ? "min-h-[1.4em] flex-1" : "h-[2.8em] shrink-0",
      )}
      style={style}
    >
      {notes === ""
        ? null
        : notes.map((n, i) => (
            <span key={i} data-check="fact" className="block">
              {n}
            </span>
          ))}
    </span>
  );
}
