import type { CSSProperties } from "react";
import { fullName, type LivePlayer, type LiveTeam } from "@/lib/live/board";
import { type HockeyGroup, hockeyChart } from "@/lib/live/hockey";
import { ChipTile, NoPlayers, TeamBar, TeamLine, recordLine, type BoardProps } from "../parts";

// Ice hockey, "Line chart", after the line charts hockey broadcasters fill in
// at the rink (mockup: app/dev/styleguide/live-board/board/HockeyLines.tsx):
// four forward lines (LW, C, RW), three defense pairs, then the goalies,
// starter first, and anyone left over as extras so nobody is missing. Uploads
// carry no lines, so lib/live/hockey.ts derives them from positions and the
// starter marks. A solid team-color wall runs between lines (the team color
// showing through the gaps).
//
// An open player takes over their line, all by CSS on data-open: the line
// grows taller (flex-grow 2.4), the open tile takes a column across all its
// rows, and the linemates stack in a narrow column beside it as number and
// name. Two or three open on one line sit side by side, each in its own
// column (voice opens up to three). The other lines get shorter and their
// stat lines drop out whole (the chips' flex-wrap). Nothing animates, nothing
// overlaps.

export function HockeyLines({ away, home }: BoardProps) {
  return (
    <div className="grid h-full grid-cols-2 gap-2">
      <TeamLines team={away} />
      <TeamLines team={home} />
    </div>
  );
}

function TeamLines({ team }: { team: LiveTeam }) {
  const groups = hockeyChart(team.players);
  return (
    <section className="flex min-h-0 flex-col" aria-label={fullName(team)}>
      <TeamBar team={team} right={recordLine(team)} />
      <TeamLine stats={team.numbers} className="bg-surface" />
      {groups.length ? (
        <div className="flex min-h-0 flex-1 flex-col gap-1 border-x-4 border-b-4 pt-1" style={{ background: team.color, borderColor: team.color }}>
          {groups.map((g) => (
            <Group key={g.id} team={team} group={g} />
          ))}
        </div>
      ) : (
        <div className="flex-1 border border-rule bg-surface">
          <NoPlayers team={team} />
        </div>
      )}
    </section>
  );
}

function Group({ team, group }: { team: LiveTeam; group: HockeyGroup<LivePlayer> }) {
  const filled = group.slots.filter(Boolean).length;
  // The linemates' rows with one, two or three of the line open.
  const vars = {
    "--cols": group.slots.length,
    "--mates1": Math.max(1, filled - 1),
    "--mates2": Math.max(1, filled - 2),
    "--mates3": Math.max(1, filled - 3),
  } as CSSProperties;
  return (
    <div
      className="grid min-h-0 flex-1 basis-0 grid-cols-[2.6rem_minmax(0,1fr)] gap-1 bg-surface p-0.5 has-[[data-open]]:grow-[2.4]"
      aria-label={group.kind === "extras" ? "Extras" : group.name}
    >
      <span
        className="grid place-items-center text-lead font-medium"
        style={{ background: team.tint, color: "#0e1116", borderLeft: `4px solid ${team.color}` }}
      >
        {group.name}
      </span>
      {/*
        At rest one place per column. Open: each open tile spans a column top to bottom (placed first, as
        their rows are fixed), and the linemates stack in the last, narrow column.
      */}
      <div
        className={[
          "group/line grid min-h-0 grid-cols-[repeat(var(--cols),minmax(0,1fr))] grid-rows-[minmax(0,1fr)] gap-1",
          "has-[[data-open]]:grid-cols-[minmax(0,1fr)_9rem] has-[[data-open]]:grid-rows-[repeat(var(--mates1),minmax(0,1fr))]",
          "has-[[data-open]~[data-open]]:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_9rem] has-[[data-open]~[data-open]]:grid-rows-[repeat(var(--mates2),minmax(0,1fr))]",
          "has-[[data-open]~[data-open]~[data-open]]:grid-cols-[repeat(3,minmax(0,1fr))_auto] has-[[data-open]~[data-open]~[data-open]]:grid-rows-[repeat(var(--mates3),minmax(0,1fr))]",
        ].join(" ")}
        style={vars}
      >
        {group.slots.map((s, i) =>
          s ? (
            <ChipTile
              key={s.player.id}
              team={team}
              player={s.player}
              label={s.label || undefined}
              stats={3}
              className="data-[open]:row-span-full"
            />
          ) : (
            <div key={`empty-${i}`} aria-hidden className="group-has-[[data-open]]/line:hidden" />
          ),
        )}
      </div>
    </div>
  );
}
