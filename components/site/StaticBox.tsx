import type { SamplePlayer } from "@/lib/site/samples";

// =============================================================================
// A player's box as a still picture, for the website's illustrations (design:
// SBBox). It is not the live board's box (components/board/LBox.tsx): nothing
// here opens, listens or changes. `size` is the base font size in px, and
// everything inside is in em, so one number scales the whole box.
// =============================================================================

function Pron({ player }: { player: SamplePlayer }) {
  return (
    <>
      {player.pron.before}
      <b className="font-extrabold">{player.pron.stressed}</b>
      {player.pron.after}
    </>
  );
}

const numberStyle = (player: SamplePlayer) => ({ backgroundColor: player.color, color: "#ffffff" });

/** The box at rest: number, name, pronunciation and one stat line. */
export function StaticBox({ player, size }: { player: SamplePlayer; size: number }) {
  return (
    <div className="flex min-w-0 flex-col border bg-white font-sb-board text-sb-board" style={{ fontSize: size, borderColor: player.color }}>
      <div className="flex items-start gap-[.35em] px-[.3em] pt-[.28em] pb-[.2em]">
        <div
          className="flex h-[1.55em] w-[1.6em] flex-none items-center justify-center font-sb-cond text-[1.4em] leading-none font-bold tabular-nums"
          style={numberStyle(player)}
        >
          {player.no}
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex justify-between gap-[.3em] text-[.56em] leading-tight whitespace-nowrap text-sb-board-2">
            <span className="truncate font-bold tracking-[.03em]">{player.first.toUpperCase()}</span>
            <span className="flex-none">{player.vitals}</span>
          </div>
          <div className="truncate text-[.92em] leading-[1.05] font-extrabold tracking-[.01em]">{player.last.toUpperCase()}</div>
          <div className="truncate text-[.78em] leading-[1.2] font-medium text-sb-stamp">
            <Pron player={player} />
          </div>
        </div>
      </div>
      {player.lines.length > 0 && (
        <div className="px-[.4em] pt-[.05em] pb-[.3em] text-[.6em] leading-[1.32] font-semibold tabular-nums">
          {player.lines.map((line, index) => (
            <div key={index}>{line}</div>
          ))}
        </div>
      )}
    </div>
  );
}

/** The box open: pronunciation biggest, then the name, the stat lines and one fact. */
export function StaticOpenBox({ player, size, newest = false }: { player: SamplePlayer; size: number; newest?: boolean }) {
  return (
    <div
      className={`flex flex-col gap-[.55em] border-[.16em] border-sb-board px-[.8em] pt-[.7em] pb-[.8em] font-sb-board text-sb-board shadow-[.45em_.45em_0_var(--color-sb-board)] ${newest ? "bg-sb-highlighter" : "bg-white"}`}
      style={{ fontSize: size }}
    >
      <div className="flex items-start gap-[.7em]">
        <div
          className="flex h-[1.45em] w-[1.5em] flex-none items-center justify-center font-sb-cond text-[2.3em] leading-none font-bold tabular-nums"
          style={numberStyle(player)}
        >
          {player.no}
        </div>
        <div className="min-w-0">
          <div className="text-[1.85em] leading-[1.05]">
            <Pron player={player} />
          </div>
          <div className="mt-[.25em] text-[1.05em] leading-[1.2]">
            <span className="text-sb-board-2">{player.first} </span>
            <b className="font-extrabold tracking-[.01em]">{player.last.toUpperCase()}</b>
          </div>
          <div className="mt-[.15em] text-[.78em] text-sb-board-2">
            {player.pos} · {player.vitals}
          </div>
        </div>
      </div>
      <div className="text-[.9em] leading-[1.4] font-bold tabular-nums">
        {player.lines.map((line, index) => (
          <div key={index}>{line}</div>
        ))}
      </div>
      {player.tag && <div className="self-start bg-sb-stamp px-[.5em] py-[.3em] text-[.78em] font-bold text-white">{player.tag}</div>}
    </div>
  );
}
