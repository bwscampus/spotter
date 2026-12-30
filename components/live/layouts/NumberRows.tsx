import { useMemo } from "react";
import { cn } from "@/lib/utils";
import { byNumber, fullName, leadColumns, nameRoom, nameSize, type LivePlayer, type LiveTeam } from "@/lib/live/board";
import type { Coach } from "@/lib/live/prep/info";
import { stillOn } from "@/lib/live/prep/sections";
import { Bio, CloseTile, Facts, LastName, NewestTag, NoPlayers, OpenFaceShell, RestFace, SayIt, StatCells, Tile, recordLine, type BoardProps } from "../parts";
import { CoachLine, coachesOf } from "../prep/Coach";
import { barlow } from "../prep/font";

// "Number rows", the board of every sport without the prep board: both teams side by
// side, a team bar, then one row per player in strict number order (00 before
// 0), starters with a filled number block. An open player grows in place (Jed,
// Dec 3): their row becomes the big tile (flex-grow 6, by CSS on data-open)
// and the other rows get shorter, instantly. The coach is under the team's name
// and its numbers are beside the players, as on every board of ours (Jed, Dec 30).

const COLUMNS = 3;
/** TUNING, in letters: a longer surname is in the narrow type, and wraps when even that is too wide. */
const LONG_NAME = 13;
const row = "grid grid-cols-[3rem_minmax(0,1fr)_repeat(3,3.25rem)] gap-x-2 px-2";

const NOTHING: NonNullable<BoardProps["rail"]> = [];

export function NumberRows({ away, home, rail = NOTHING, orders, flip = false }: BoardProps) {
  const coaches = useMemo(() => coachesOf(away, home, rail), [away, home, rail]);
  // The home team sits on the right (answer 16) until the teams are flipped.
  return (
    <div className="grid h-full grid-cols-2 gap-2">
      {(flip ? [home, away] : [away, home]).map((team) => (
        <TeamRows key={team.side} team={team} on={stillOn(team.players, orders?.[team.side])} coach={coaches[team.side]} coachLines={coaches.lines} />
      ))}
    </div>
  );
}

function TeamRows({ team, on, coach, coachLines }: { team: LiveTeam; on: readonly LivePlayer[]; coach: Coach | null; coachLines: number }) {
  const players = [...on].sort(byNumber);
  const columns = leadColumns(players, COLUMNS);
  const league = team.numbers.find((n) => n.label === "League")?.value;
  return (
    <section className="flex min-h-0 flex-col border border-rule bg-surface" aria-label={fullName(team)}>
      <h2 className="flex flex-wrap items-baseline gap-x-2 px-2" style={{ background: team.color, color: team.onColor }}>
        {/* The top bar has both whole names; the matchup beside the players has the averages. */}
        <span className="text-title font-medium">{team.mascot || team.school}</span>
        <span className="ml-auto text-body tabular-nums">{[recordLine(team), league && `${league} league`].filter(Boolean).join(", ")}</span>
      </h2>
      {coachLines ? (
        <div className="pb-vars">
          <CoachLine coach={coach} lines={coachLines} />
        </div>
      ) : null}
      <div className={`${row} items-end border-b border-rule text-body text-slate`}>
        <span className="text-center">#</span>
        <span>Player</span>
        {Array.from({ length: COLUMNS }, (_, i) => (
          <span key={i} className="text-right text-[14px] leading-tight [overflow-wrap:anywhere]">
            {columns[i] ?? ""}
          </span>
        ))}
      </div>
      {players.length ? (
        <ol className="flex min-h-0 flex-1 flex-col">
          {players.map((p) => (
            <Tile
              key={p.id}
              as="li"
              team={team}
              player={p}
              className="flex min-h-0 grow-1 basis-0 data-[open]:grow-6 data-[open]:border-y-2"
              style={{ borderColor: team.color }}
            >
              <Row team={team} player={p} columns={columns} />
              <OpenSpace team={team} player={p} />
            </Tile>
          ))}
        </ol>
      ) : (
        <NoPlayers team={team} />
      )}
    </section>
  );
}

function Row({ team, player, columns }: { team: LiveTeam; player: LivePlayer; columns: string[] }) {
  return (
    <RestFace player={player} className={`${row} h-full w-full [container-type:size] items-center border-b border-rule/70 text-left hover:bg-page`}>
      <span
        className="grid h-[90%] max-h-10 place-items-center leading-none font-medium tabular-nums"
        style={{
          fontSize: "min(var(--text-title), 76cqh)",
          ...(player.starter ? { background: team.color, color: team.onColor } : { color: team.textColor, boxShadow: `inset 0 0 0 2px ${team.color}` }),
        }}
      >
        {player.jersey}
      </span>
      {/* The surname has the whole width, so it's never cut. The first name is over it, or before it in a row too short for two lines: there it wraps out of sight when both don't fit. */}
      <span className="grid h-full min-w-0 content-center overflow-hidden [container-type:size]">
        <span
          className="flex min-w-0 flex-col-reverse overflow-hidden leading-[1.05] [@container_(max-height:41px)]:h-[1.05em] [@container_(max-height:41px)]:flex-row-reverse [@container_(max-height:41px)]:flex-wrap [@container_(max-height:41px)]:items-baseline [@container_(max-height:41px)]:justify-end [@container_(max-height:41px)]:gap-x-2"
          style={
            player.last.length > LONG_NAME
              ? {
                  fontFamily: barlow.style.fontFamily,
                  fontWeight: 800,
                  textRendering: "geometricPrecision",
                  fontSize: `min(84cqh, clamp(13px, ${(100 / (nameRoom(player.last) * 0.53)).toFixed(2)}cqw, 22px))`,
                }
              : { fontSize: `min(84cqh, ${nameSize(player.last, 22, 13)})` }
          }
        >
          <span className={cn("max-w-full uppercase", player.last.length > LONG_NAME ? "[overflow-wrap:anywhere]" : "truncate font-medium tracking-[-0.01em]")}>
            {player.last}
          </span>
          <span className="max-w-full truncate text-slate" style={{ fontSize: "min(var(--text-body), 84cqh)" }}>
            {player.first}
          </span>
        </span>
      </span>
      {Array.from({ length: COLUMNS }, (_, i) => (
        <span key={i} className="text-right leading-none tabular-nums" style={{ fontSize: "min(var(--text-body), 80cqh)" }}>
          {player.lead.find((s) => s.label === columns[i])?.value ?? ""}
        </span>
      ))}
    </RestFace>
  );
}

function OpenSpace({ team, player }: { team: LiveTeam; player: LivePlayer }) {
  return (
    <OpenFaceShell player={player} className="flex h-full w-full flex-col overflow-hidden" style={{ background: team.tint }}>
      <div className="flex shrink-0 items-center gap-2 pt-1 pr-1 pl-2">
        <span
          className="grid h-14 min-w-14 shrink-0 place-items-center px-1 text-display leading-none font-medium tabular-nums"
          style={{ background: team.color, color: team.onColor }}
        >
          {player.jersey}
        </span>
        <div className="min-w-0 flex-1">
          <p className="flex flex-wrap items-baseline gap-x-2 text-body leading-tight">
            {player.first} <Bio player={player} className="text-ink" />
          </p>
          <LastName player={player} max={40} />
        </div>
        <NewestTag team={team} />
        <CloseTile player={player} />
      </div>
      <SayIt team={team} player={player} className="px-2" />
      <StatCells stats={[...player.lead, ...player.more.slice(0, 2)]} className="h-[1.25em] shrink-0 overflow-hidden px-2" />
      <Facts player={player} className="[&>li]:px-2" />
    </OpenFaceShell>
  );
}
