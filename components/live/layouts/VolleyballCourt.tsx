import type { CSSProperties, ReactNode } from "react";
import { fullName, type LivePlayer, type LiveTeam } from "@/lib/live/board";
import { courtTracks, volleyballChart, volleyballLabel } from "@/lib/live/volleyball";
import { Barrier, ChipTile, NoPlayers, NumberBlock, OpenFace, RestFace, TeamBar, TeamLine, Tile, recordLine, type BoardProps } from "../parts";

// Volleyball, "Rotation", after the starting lineup coaches hand in (mockup:
// app/dev/styleguide/live-board/board/VolleyballCourt.tsx): the starters on
// the court in serving order (I right back, II right front, III middle front,
// IV left front, V left back, VI middle back), the libero apart, then the
// bench in number order, with a solid team-color wall between the three.
// Uploads carry no rotation, so lib/live/volleyball.ts takes the starters in
// roster order as the serving order.
//
// An open player grows in place (Jed, Dec 3). On the bench their row becomes
// the big tile and the other rows get shorter (CSS on data-open). On the court
// their column gets wider and their row taller: which track depends on which
// cell is open, so arrangeCourt writes the court's tracks after every open and
// close (boardWriter's `arrange`). The court, libero and bench bands grow by
// CSS (has-[[data-open]]). Nothing animates, nothing overlaps.

/** Heights in bench rows: the court's two rows, the libero band, and what an open tile adds. */
const COURT_ROWS = "grow-[5.5] has-[[data-open]]:grow-[9.5]";
const LIBERO_BAND = "grow-[2.2] has-[[data-open]]:grow-[5]";
const GROW = 4;

export function VolleyballCourt({ away, home }: BoardProps) {
  return (
    <div className="grid h-full grid-cols-2 gap-2">
      <TeamCourt team={away} />
      <TeamCourt team={home} />
    </div>
  );
}

/** The court's tracks: the open tile's column wider, its row taller; even when nothing on that court is open. */
export function arrangeCourt(root: HTMLElement): void {
  for (const court of root.querySelectorAll<HTMLElement>("[data-court]")) {
    const spot = court.querySelector("[data-tile][data-open]")?.closest<HTMLElement>("[data-spot]");
    if (!spot) {
      court.style.gridTemplateColumns = "";
      court.style.gridTemplateRows = "";
      continue;
    }
    const { columns, rows } = courtTracks({ col: Number(spot.dataset.col), row: Number(spot.dataset.row) });
    court.style.gridTemplateColumns = columns;
    court.style.gridTemplateRows = rows;
  }
}

function TeamCourt({ team }: { team: LiveTeam }) {
  const { court, liberos, bench } = volleyballChart(team.players);
  const bands: { key: string; node: ReactNode }[] = [];
  if (court.length) {
    bands.push({
      key: "court",
      node: (
        <>
          <p className="shrink-0 border-b-4 text-center text-body leading-snug text-slate" style={{ borderColor: team.color }}>
            Net
          </p>
          {/* The tracks live in the class so arrangeCourt's inline ones win and clearing them restores these. */}
          <div data-court className={`grid min-h-0 basis-0 grid-cols-3 grid-rows-2 gap-1 p-1 ${COURT_ROWS}`} aria-label="Court">
            {court.map((s) => (
              <div
                key={s.player.id}
                data-spot={s.zone}
                data-col={s.col}
                data-row={s.row}
                className="flex min-h-0 min-w-0"
                style={{ gridColumn: s.col, gridRow: s.row }}
              >
                <ChipTile team={team} player={s.player} label={volleyballLabel(s.player.position)} stats={2} className="flex-1" />
              </div>
            ))}
          </div>
        </>
      ),
    });
  }
  if (liberos.length) {
    bands.push({
      key: "libero",
      node: (
        <div className={`flex min-h-0 basis-0 gap-1 p-1 ${LIBERO_BAND}`} aria-label="Libero">
          {liberos.map((p) => (
            <ChipTile key={p.id} team={team} player={p} label="Libero" stats={3} className="flex-1 data-[open]:grow-[3]" />
          ))}
        </div>
      ),
    });
  }
  if (bench.length) {
    bands.push({
      key: "bench",
      node: (
        <ol
          className="flex min-h-0 grow-(--rows) basis-0 flex-col px-1 has-[[data-open]]:grow-(--open-rows)"
          style={{ "--rows": bench.length, "--open-rows": bench.length + GROW } as CSSProperties}
          aria-label="Bench"
        >
          {bench.map((p) => (
            <Tile key={p.id} as="li" team={team} player={p} className="flex min-h-0 grow basis-0 data-[open]:grow-[5]">
              <BenchRow team={team} player={p} />
              <OpenFace team={team} player={p} />
            </Tile>
          ))}
        </ol>
      ),
    });
  }
  return (
    <section className="flex min-h-0 flex-col border border-rule bg-surface" aria-label={fullName(team)}>
      <TeamBar team={team} right={recordLine(team)} />
      <TeamLine stats={team.numbers} />
      {team.players.length ? (
        bands.map((b, i) => (
          <Band key={b.key} team={team} wall={i > 0}>
            {b.node}
          </Band>
        ))
      ) : (
        <NoPlayers team={team} />
      )}
    </section>
  );
}

/** A band of the board, with the team-color wall above it when it isn't the first. */
function Band({ team, wall, children }: { team: LiveTeam; wall: boolean; children: ReactNode }) {
  return (
    <>
      {wall ? <Barrier team={team} /> : null}
      {children}
    </>
  );
}

function BenchRow({ team, player }: { team: LiveTeam; player: LivePlayer }) {
  const stat = player.lead[0];
  return (
    <RestFace player={player} className="flex w-full min-w-0 items-center gap-1.5 border-b border-rule/70 text-left text-body leading-none hover:bg-page">
      <NumberBlock team={team} player={player} className="h-[90%] max-h-10 min-w-[2.4rem] text-lead" />
      <span className="min-w-0 flex-1 truncate py-0.5 leading-tight">
        <span className="font-medium uppercase">{player.last}</span> <span className="text-slate">{player.first}</span>
      </span>
      <span className="shrink-0 text-slate">{volleyballLabel(player.position)}</span>
      <span className="w-[5.5rem] shrink-0 truncate pr-1 text-right tabular-nums">{stat ? `${stat.value} ${stat.label}` : ""}</span>
    </RestFace>
  );
}
