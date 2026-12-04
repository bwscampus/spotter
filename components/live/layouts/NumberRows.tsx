import { byNumber, fullName, leadColumns, type LivePlayer, type LiveTeam } from "@/lib/live/board";
import {
  Bio,
  CloseTile,
  Facts,
  LastName,
  NewestTag,
  NoPlayers,
  OpenFaceShell,
  RestFace,
  SayIt,
  StatCells,
  TeamLine,
  Tile,
  recordLine,
  type BoardProps,
} from "../parts";

// Layout C, "Number rows", after Jed's basketball prep board (mockup:
// app/dev/styleguide/live-board/board/NumberRows.tsx): both teams side by
// side, a team bar, then one row per player in strict number order (00 before
// 0), starters with a filled number block. An open player grows in place (Jed,
// Dec 3): their row becomes the big tile (flex-grow 6, by CSS on data-open)
// and the other rows get shorter, instantly. Also every sport without a board
// of its own.

const COLUMNS = 3;
const row = "grid grid-cols-[3rem_minmax(0,1fr)_repeat(3,3.25rem)] gap-x-2 px-2";

export function NumberRows({ away, home }: BoardProps) {
  // Basketball's home team sits on the right (answer 16).
  return (
    <div className="grid h-full grid-cols-2 gap-2">
      <TeamRows team={away} />
      <TeamRows team={home} />
    </div>
  );
}

function TeamRows({ team }: { team: LiveTeam }) {
  const players = [...team.players].sort(byNumber);
  const columns = leadColumns(players, COLUMNS);
  return (
    <section className="flex min-h-0 flex-col border border-rule bg-surface" aria-label={fullName(team)}>
      <h2 className="flex items-baseline gap-2 px-2" style={{ background: team.color, color: team.onColor }}>
        <span className="truncate text-title font-medium">{fullName(team)}</span>
        <span className="ml-auto text-body whitespace-nowrap tabular-nums">{recordLine(team)}</span>
      </h2>
      <TeamLine stats={team.numbers} />
      <div className={`${row} items-baseline border-b border-rule text-body text-slate`}>
        <span className="text-center">#</span>
        <span>Player</span>
        {Array.from({ length: COLUMNS }, (_, i) => (
          <span key={i} className="truncate text-right">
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
    <RestFace player={player} className={`${row} w-full items-center border-b border-rule/70 text-left hover:bg-page`}>
      <span
        className="grid h-[90%] max-h-10 place-items-center text-title leading-none font-medium tabular-nums"
        style={player.starter ? { background: team.color, color: team.onColor } : { color: team.textColor, boxShadow: `inset 0 0 0 2px ${team.color}` }}
      >
        {player.jersey}
      </span>
      <span className="flex min-w-0 items-baseline gap-2">
        <span className="shrink-0 text-body text-slate">{player.first}</span>
        <LastName player={player} max={26} className="min-w-0 flex-1" />
      </span>
      {Array.from({ length: COLUMNS }, (_, i) => (
        <span key={i} className="text-right text-body tabular-nums">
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
          <p className="flex items-baseline gap-2 overflow-hidden text-body leading-tight">
            {player.first} <Bio player={player} className="min-w-0 truncate text-ink" />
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
