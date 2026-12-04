import { type BoardPlayer, type BoardTeam, byNumber, type OpenTile } from "./mockBoard";
import { Bio, CloseTile, LastName, NewestTag, StatCells, TeamLine } from "./parts";

// Layout C, "Number rows", after Jed's basketball prep board: both teams side
// by side, a team bar, then one row per player in strict number order (00
// before 0), starters with a filled number block, first name and LAST name
// (how to say a hard name, and position and year, show when the player opens).
// The team's numbers sit on one line under its bar. An open player grows in
// place (Jed, Dec 3): their row becomes the big tile and the other rows get
// shorter, instantly. A team shows one open player at a time, so a new one
// from the same team replaces it. Nothing overlaps.

/** How much taller an open row is than a resting one. */
const OPEN_ROWS = 6;

export function NumberRows({ teams, open }: { teams: BoardTeam[]; open: OpenTile[] }) {
  return (
    <div className="grid h-full grid-cols-2 gap-2">
      {teams.map((team) => (
        <TeamRows key={team.key} team={team} open={open.find((t) => t.team === team.key) ?? null} />
      ))}
    </div>
  );
}

function TeamRows({ team, open }: { team: BoardTeam; open: OpenTile | null }) {
  const players = [...team.players].sort(byNumber);
  const openPlayer = open ? players.find((p) => p.jersey === open.jersey) : undefined;
  return (
    <section className="flex min-h-0 flex-col border border-rule bg-surface" aria-label={`${team.school} ${team.mascot}`}>
      <h2 className="flex items-baseline gap-2 px-2" style={{ background: team.color, color: team.onColor }}>
        <span className="truncate text-title font-medium">
          {team.school} {team.mascot}
        </span>
        <span className="ml-auto text-body whitespace-nowrap tabular-nums">
          {team.record}, {team.streak}
        </span>
      </h2>
      <TeamLine
        team={team}
        stats={[
          { label: "League", value: team.league },
          { label: "PPG", value: team.ppg },
          { label: "Allowed", value: team.oppPpg },
        ]}
      />
      <div className="grid grid-cols-[3rem_minmax(0,1fr)_repeat(3,3.25rem)] items-baseline gap-x-2 border-b border-rule px-2 text-body text-slate">
        <span className="text-center">#</span>
        <span>Player</span>
        <span className="text-right">PTS</span>
        <span className="text-right">REB</span>
        <span className="text-right">AST</span>
      </div>
      <ol className="flex min-h-0 flex-1 flex-col">
        {players.map((p) =>
          openPlayer?.jersey === p.jersey && open ? (
            <li key={p.jersey} className="flex min-h-0 border-y-2" style={{ flexGrow: OPEN_ROWS, flexBasis: 0, borderColor: team.color }}>
              <OpenSpace team={team} player={p} newest={open.newest} />
            </li>
          ) : (
            <Row key={p.jersey} team={team} player={p} />
          ),
        )}
      </ol>
    </section>
  );
}

function OpenSpace({ team, player, newest }: { team: BoardTeam; player: BoardPlayer; newest: boolean }) {
  return (
    <article className="flex h-full w-full flex-col overflow-hidden" style={{ background: team.tint }} aria-label={`${player.first} ${player.last}, open`}>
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
        {newest ? <NewestTag team={team} /> : null}
        <CloseTile player={player} />
      </div>
      {player.respelling ? (
        <p className="shrink-0 truncate px-2 text-lead leading-tight" style={{ color: team.textColor }}>
          Say it: {player.respelling}
        </p>
      ) : null}
      <StatCells stats={[...player.lead, ...player.more.slice(0, 2)]} className="shrink-0 px-2" />
      <ul className="flex min-h-0 flex-1 flex-col flex-wrap content-start overflow-hidden text-body leading-snug [&>li]:w-full [&>li]:shrink-0 [&>li]:px-2">
        {player.facts.map((f) => (
          <li key={f} className="truncate">
            {f}
          </li>
        ))}
      </ul>
    </article>
  );
}

function Row({ team, player }: { team: BoardTeam; player: BoardPlayer }) {
  return (
    <li className="flex min-h-0" style={{ flexGrow: 1, flexBasis: 0 }}>
      <button
        type="button"
        aria-label={`Open ${player.first} ${player.last}`}
        className="grid w-full grid-cols-[3rem_minmax(0,1fr)_repeat(3,3.25rem)] items-center gap-x-2 border-b border-rule/70 px-2 text-left hover:bg-page"
      >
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
        {player.lead.slice(0, 3).map((s) => (
          <span key={s.label} className="text-right text-body tabular-nums">
            {s.value}
          </span>
        ))}
      </button>
    </li>
  );
}
