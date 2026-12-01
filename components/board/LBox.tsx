import { numberBlock, teamLine } from "@/lib/board/teamColor";
import type { BoardPlayer, BoardTeam, OverlayDir, Seat } from "@/lib/board/types";

// =============================================================================
// One player's box on the live board (design: LBox).
//
// At rest it shows the number and how to say the name. When the player is
// named, or the box is tapped, an overlay opens over it with everything else.
//
// The overlay is drawn here once, hidden, before the game starts. Opening a
// box during a game never draws anything: components/board/boardWriter.ts
// only un-hides this overlay and sets a few data- attributes on it, and the
// classes below read those attributes:
//
//   data-newest  the newest open box: highlighter fill, heavy border, the X button
//   data-dupe    two open players share a surname: the FIRST name is the bold one
//   data-view    "scoring" puts the scoring line first
//
// Nothing in here animates, ever (docs/SPEC.md section 7). Every size is in
// em, so the whole board scales from one base font size.
// =============================================================================

/** How the box at rest names the player. */
export type RestOrder = "pronunciation-first" | "surname-first";

/** "#22 Marco Castellano", for screen readers. */
export function boxLabel(player: BoardPlayer): string {
  return `#${player.no} ${player.first} ${player.last}`.replace(/\s+/g, " ").trim();
}

/** A pronunciation with its stressed syllable heavy. */
function Pronunciation({ player }: { player: BoardPlayer }) {
  if (!player.pron) return null;
  return (
    <>
      {player.pron.before}
      <b className="font-extrabold">{player.pron.stressed}</b>
      {player.pron.after}
    </>
  );
}

/** What an open box shows, by seat (docs/DESIGN_HANDOFF.md, Settings, Seat). PA: number, name and pronunciation only. */
function detailFor(player: BoardPlayer, seat: Seat): { meta: string; lines: string[]; scoring: string; tags: string[] } {
  if (seat === "pa") return { meta: "", lines: [], scoring: "", tags: [] };
  if (seat === "pbp") return { meta: player.meta, lines: player.lines.slice(0, 2), scoring: player.scoring, tags: player.facts.slice(0, 1) };
  return { meta: player.meta, lines: player.lines, scoring: player.scoring, tags: player.facts };
}

const OVERLAY_AT: Record<OverlayDir, string> = {
  dr: "top-[-.45em] left-[-.45em]",
  dl: "top-[-.45em] right-[-.45em]",
  ur: "bottom-[-.45em] left-[-.45em]",
  ul: "bottom-[-.45em] right-[-.45em]",
};

/** The open box. `floating`: it sits over its resting box. Otherwise it is a pop-up in the corner stack. */
function Overlay({
  player,
  team,
  starter,
  seat,
  dir,
  floating,
  onClose,
}: {
  player: BoardPlayer;
  team: BoardTeam;
  starter: boolean;
  seat: Seat;
  dir: OverlayDir;
  floating: boolean;
  onClose: () => void;
}) {
  const detail = detailFor(player, seat);
  // The scoring line is extra only when the regular lines don't already say it.
  const scoring = detail.scoring && !detail.lines.includes(detail.scoring) ? detail.scoring : "";
  return (
    <div
      data-overlay=""
      data-newest="false"
      data-dupe="false"
      data-view="facts"
      hidden={floating}
      role="group"
      aria-label={`${boxLabel(player)}, open`}
      className={`group box-border flex w-[19em] flex-col gap-[.4em] border border-sb-board bg-white px-[.65em] pt-[.55em] pb-[.65em] text-left shadow-[.4em_.4em_0_var(--color-sb-ink)] data-[newest=true]:border-[.22em] data-[newest=true]:bg-sb-highlighter ${floating ? `absolute ${OVERLAY_AT[dir]}` : "relative"}`}
    >
      <div className="flex items-start gap-[.5em]">
        <span
          className="box-border min-w-[1.2em] flex-none px-[.14em] py-[.08em] text-center font-sb-cond text-[2.3em] leading-none font-bold tabular-nums"
          style={numberBlock(team, starter)}
        >
          {player.no}
        </span>
        <div className="min-w-0">
          {player.pron ? (
            <div className="text-[1.75em] leading-[1.05] font-medium wrap-anywhere text-sb-stamp">
              <Pronunciation player={player} />
            </div>
          ) : (
            <div className="text-[1.75em] leading-[1.05] font-extrabold">{player.last.toUpperCase()}</div>
          )}
          {/* The name twice: as usual, and with the first name heavy for when two open players share a surname. */}
          <div className="mt-[.15em] text-[1.15em] leading-[1.2] group-data-[dupe=true]:hidden">
            <span className="text-sb-board-2">{player.first} </span>
            <span className="font-extrabold">{player.last.toUpperCase()}</span>
          </div>
          <div className="mt-[.15em] hidden text-[1.15em] leading-[1.2] group-data-[dupe=true]:block">
            <span className="font-extrabold">{player.first.toUpperCase()} </span>
            <span>{player.last}</span>
          </div>
          {detail.meta && <div className="text-[1em] leading-[1.3] text-sb-board-2">{detail.meta}</div>}
        </div>
      </div>
      {(detail.lines.length > 0 || scoring) && (
        <div className="text-[1em] leading-[1.35] font-bold tabular-nums">
          {/* The same lines in both orders. A scoring word only changes which order shows. */}
          <div className="group-data-[view=scoring]:hidden">
            {detail.lines.map((line, index) => (
              <div key={index}>{line}</div>
            ))}
            {scoring && <div>{scoring}</div>}
          </div>
          <div className="hidden group-data-[view=scoring]:block">
            {scoring && <div>{scoring}</div>}
            {detail.lines.map((line, index) => (
              <div key={index}>{line}</div>
            ))}
          </div>
        </div>
      )}
      {detail.tags.map((tag, index) => (
        <div key={index} className="self-start bg-sb-stamp px-[.45em] py-[.2em] text-[1em] leading-[1.25] font-bold text-white">
          {tag}
        </div>
      ))}
      <button
        type="button"
        onClick={onClose}
        className="hidden min-h-[max(2.45em,var(--board-target,44px))] cursor-pointer items-center gap-[.4em] self-start border border-sb-ink bg-white px-[.6em] font-sb-board text-[1em] font-semibold text-sb-ink group-data-[newest=true]:inline-flex"
      >
        <kbd className="border border-sb-ink px-[.3em] font-sb-mono text-[1em] font-bold">X</kbd>
        Wrong player
      </button>
    </div>
  );
}

export interface LBoxProps {
  player: BoardPlayer;
  team: BoardTeam;
  /** A filled number block. */
  starter: boolean;
  seat: Seat;
  dir: OverlayDir;
  order: RestOrder;
  /** Number-order boards put the position before the name. */
  showPos?: boolean;
  /** A small chip instead of a box: a backup or a specialist. */
  chip?: boolean;
  /** A chip's role, before the name: "K", "LS". */
  role?: string;
  onPick: (key: string) => void;
  onClose: () => void;
}

/** A box or a chip, with its hidden overlay. */
export function LBox({ player, team, starter, seat, dir, order, showPos = false, chip = false, role = "", onPick, onClose }: LBoxProps) {
  const lastUpper = player.last.toUpperCase();
  const pronFirst = player.pron !== null && order === "pronunciation-first";
  const posPrefix = showPos && player.pos ? `${player.pos} · ` : "";

  return (
    <div data-box={chip ? "chip" : "box"} data-key={player.key} className={`relative min-w-0 font-sb-board text-sb-board ${chip ? "" : "h-full"}`}>
      {chip ? (
        <button
          type="button"
          data-rest=""
          aria-label={boxLabel(player)}
          aria-expanded="false"
          onClick={() => onPick(player.key)}
          className="m-0 box-border flex min-h-[max(2.45em,var(--board-target,44px))] cursor-pointer items-stretch gap-[.4em] border bg-white p-0 pr-[.5em] font-sb-board text-[1em] text-inherit"
          style={teamLine(team)}
        >
          <span
            className="box-border flex min-w-[1.85em] items-center justify-center px-[.15em] font-sb-cond text-[1.15em] leading-none font-bold tabular-nums"
            style={numberBlock(team, starter)}
          >
            {player.no}
          </span>
          {role && <span className="self-center font-bold text-sb-board-2">{role}</span>}
          <span className="self-center font-bold whitespace-nowrap">{lastUpper}</span>
        </button>
      ) : (
        <button
          type="button"
          data-rest=""
          aria-label={boxLabel(player)}
          aria-expanded="false"
          onClick={() => onPick(player.key)}
          className="m-0 box-border flex h-full min-h-[4.6em] w-full min-w-0 cursor-pointer flex-col gap-[.18em] border bg-white px-[.35em] pt-[.3em] pb-[.35em] text-left font-sb-board text-[1em] text-inherit"
          style={teamLine(team)}
        >
          <span className="block w-full min-w-0">
            <span
              className="float-left mr-[.3em] mb-[.1em] box-border min-w-[1.2em] px-[.12em] py-[.08em] text-center font-sb-cond text-[1.78em] leading-none font-bold tabular-nums"
              style={numberBlock(team, starter)}
            >
              {player.no}
            </span>
            {pronFirst ? (
              <span className="text-[1.55em] leading-[1.08] font-medium wrap-anywhere text-sb-stamp">
                <Pronunciation player={player} />
              </span>
            ) : (
              <span className="text-[1.55em] leading-[1.08] font-extrabold tracking-[.01em] wrap-anywhere">{lastUpper}</span>
            )}
          </span>
          {pronFirst ? (
            <span className="block min-w-0 clear-both text-[1em] leading-[1.15]">
              {posPrefix}
              <span className="text-sb-board-2">{player.first} </span>
              <b className="font-bold">{lastUpper}</b>
            </span>
          ) : player.pron ? (
            <span className="block min-w-0 clear-both text-[1em] leading-[1.15]">
              {posPrefix}
              <span className="text-sb-stamp">
                <Pronunciation player={player} />
              </span>
              <span className="text-sb-board-2"> · {player.first}</span>
            </span>
          ) : (
            <span className="block clear-both text-[1em] leading-[1.15] text-sb-board-2">
              {posPrefix}
              {player.first}
            </span>
          )}
        </button>
      )}
      <Overlay player={player} team={team} starter={starter} seat={seat} dir={dir} floating onClose={onClose} />
    </div>
  );
}

/** A player's pop-up for the corner stack: the open box with no resting box under it. Hidden until the writer shows it. */
export function LPop({ player, team, starter, seat, onClose }: Pick<LBoxProps, "player" | "team" | "starter" | "seat" | "onClose">) {
  return (
    <div data-box="pop" data-key={player.key} hidden className="font-sb-board text-sb-board">
      <Overlay player={player} team={team} starter={starter} seat={seat} dir="dl" floating={false} onClose={onClose} />
    </div>
  );
}
