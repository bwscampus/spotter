import type { CSSProperties, ReactNode } from "react";
import { fullName, type LivePlayer, type LiveStat, type LiveTeam } from "@/lib/live/board";
import { battingStats, lineupChart, pitchingStats, statColumns } from "@/lib/live/baseball";
import { Barrier, NoPlayers, NumberBlock, OpenFace, RestFace, TeamBar, TeamLine, Tile, recordLine, type BoardProps } from "../parts";

// Baseball (and softball), "Lineup card", after the PA scorecard and broadcast
// scorebooks (mockup: app/dev/styleguide/live-board/board/BaseballLineup.tsx):
// the team's numbers on one line, the batting order with positions and the
// batting numbers, then the pitchers (the starter first) with their pitching
// numbers, then the bench on two lines, with a solid team-color wall between
// the three. Uploads carry no batting order, so lib/live/baseball.ts derives
// it from the starters in roster order. Column heads come from the data.
//
// An open player grows in place (Jed, Dec 3), all by CSS on data-open: in the
// order or the pitchers their row becomes the big tile (flex-grow 5) and the
// other rows get shorter; on the bench their name becomes the big tile above
// the bench's two lines. A two-way starter is drawn in the order and the
// pitchers, each with its own `place`. Nothing animates, nothing overlaps.

/** How much taller an open row is than a resting one. */
const OPEN_ROWS = 5;
const BATTING_COLUMNS = 3;
const PITCHING_COLUMNS = 4;

/** A row of the order or the pitchers: one share of its list's height, five when open. */
const ROW = "flex min-h-0 grow basis-0 data-[open]:grow-[5]";

/** A list's values for its column heads, blank where a player has none. */
const values = (stats: LiveStat[], columns: string[]) => columns.map((c) => stats.find((s) => s.label === c)?.value ?? "");

const tracks = (lead: string, columns: number) => `1.4rem 2.4rem minmax(0,1fr) ${lead}repeat(${columns},3rem)`;

export function BaseballLineup({ away, home }: BoardProps) {
  return (
    <div className="grid h-full grid-cols-2 gap-2">
      <TeamCard team={away} />
      <TeamCard team={home} />
    </div>
  );
}

function TeamCard({ team }: { team: LiveTeam }) {
  const { order, pitchers, bench } = lineupChart(team.players);
  const batCols = statColumns(
    order.map((o) => battingStats(o.player)),
    BATTING_COLUMNS,
  );
  const pitchCols = statColumns(
    pitchers.map((x) => pitchingStats(x.player)),
    PITCHING_COLUMNS,
  );
  const batTracks = tracks("2.4rem ", batCols.length);
  const pitchTracks = tracks("", pitchCols.length);
  const groups: { key: string; node: ReactNode }[] = [];
  if (order.length) {
    groups.push({
      key: "order",
      node: (
        <>
          <Head tracks={batTracks} labels={["", "#", "Batting", "Pos", ...batCols]} />
          <Rows count={order.length} label="Batting order">
            {order.map((o) => (
              <Tile key={o.player.id} as="li" team={team} player={o.player} place="bat" className={ROW}>
                <Line team={team} player={o.player} tracks={batTracks} lead={String(o.spot)} cells={[o.pos, ...values(battingStats(o.player), batCols)]} />
                <OpenFace team={team} player={o.player} />
              </Tile>
            ))}
          </Rows>
        </>
      ),
    });
  }
  if (pitchers.length) {
    groups.push({
      key: "pitchers",
      node: (
        <>
          <Head tracks={pitchTracks} labels={["", "#", "Pitchers", ...pitchCols]} />
          <Rows count={pitchers.length} label="Pitchers">
            {pitchers.map((x) => (
              <Tile key={x.player.id} as="li" team={team} player={x.player} place="pitch" className={ROW}>
                <Line team={team} player={x.player} tracks={pitchTracks} lead={x.label} cells={values(pitchingStats(x.player), pitchCols)} />
                <OpenFace team={team} player={x.player} />
              </Tile>
            ))}
          </Rows>
        </>
      ),
    });
  }
  if (bench.length) {
    groups.push({
      key: "bench",
      node: (
        // Two lines of names at rest; whatever doesn't fit is left out whole. A
        // bench player who opens moves to the front as the big tile, the two
        // lines staying below it.
        <ul
          className="flex h-[3.2rem] shrink-0 flex-wrap content-start gap-x-3 overflow-hidden px-1 text-body leading-[1.6rem] has-[[data-open]]:h-auto has-[[data-open]]:min-h-0 has-[[data-open]]:shrink has-[[data-open]]:grow-[10] has-[[data-open]]:basis-0"
          aria-label="Bench"
        >
          <li className="text-slate">Bench</li>
          {bench.map(({ player, pos }) => (
            <Tile
              key={player.id}
              as="li"
              team={team}
              player={player}
              className="flex data-[open]:order-first data-[open]:h-[calc(100%-3.2rem)] data-[open]:basis-full data-[open]:pt-1"
            >
              <RestFace player={player} className="text-left whitespace-nowrap hover:bg-page">
                <span className="font-medium tabular-nums" style={{ color: team.textColor }}>
                  {player.jersey}
                </span>{" "}
                {player.last} <span className="text-slate">{pos}</span>
              </RestFace>
              <OpenFace team={team} player={player} />
            </Tile>
          ))}
        </ul>
      ),
    });
  }
  return (
    <section className="flex min-h-0 flex-col border border-rule bg-surface" aria-label={fullName(team)}>
      <TeamBar team={team} right={recordLine(team)} />
      <TeamLine stats={team.numbers} />
      {team.players.length ? (
        groups.map((g, i) => (
          <Group key={g.key} team={team} wall={i > 0}>
            {g.node}
          </Group>
        ))
      ) : (
        <NoPlayers team={team} />
      )}
    </section>
  );
}

/** A group of the card, with the team-color wall above it when it isn't the first. */
function Group({ team, wall, children }: { team: LiveTeam; wall: boolean; children: ReactNode }) {
  return (
    <>
      {wall ? <Barrier team={team} /> : null}
      {children}
    </>
  );
}

/** A list of rows: one share of the card per row, OPEN_ROWS - 1 more while one of them is open. */
function Rows({ count, label, children }: { count: number; label: string; children: ReactNode }) {
  return (
    <ol
      className="flex min-h-0 grow-(--rows) basis-0 flex-col has-[[data-open]]:grow-(--open-rows)"
      style={{ "--rows": count, "--open-rows": count + OPEN_ROWS - 1 } as CSSProperties}
      aria-label={label}
    >
      {children}
    </ol>
  );
}

function Head({ tracks, labels }: { tracks: string; labels: string[] }) {
  return (
    <div
      className="grid shrink-0 items-baseline gap-x-1.5 border-b border-rule bg-page px-1 text-body leading-snug text-slate"
      style={{ gridTemplateColumns: tracks }}
    >
      {labels.map((l, i) => (
        <span key={i} className={i >= 3 ? "truncate text-right" : i === 1 ? "text-center" : "truncate"}>
          {l}
        </span>
      ))}
    </div>
  );
}

function Line({ team, player, tracks, lead, cells }: { team: LiveTeam; player: LivePlayer; tracks: string; lead: string; cells: string[] }) {
  return (
    <RestFace
      player={player}
      className="grid w-full items-center gap-x-1.5 border-b border-rule/70 px-1 text-left text-body leading-none hover:bg-page"
      style={{ gridTemplateColumns: tracks }}
    >
      <span className="text-slate tabular-nums">{lead}</span>
      <NumberBlock team={team} player={player} className="h-[90%] max-h-9 text-lead" />
      <span className="min-w-0 truncate py-0.5 leading-tight">
        <span className="font-medium uppercase">{player.last}</span> <span className="text-slate">{player.first}</span>
      </span>
      {cells.map((c, i) => (
        <span key={i} className="truncate text-right tabular-nums">
          {c}
        </span>
      ))}
    </RestFace>
  );
}
