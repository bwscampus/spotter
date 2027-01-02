"use client";

import { ArrowLeftRight, Maximize, Minimize } from "lucide-react";
import { Fragment, useEffect, useLayoutEffect, useRef, useState } from "react";
import { buttonClass } from "@/components/ds/Button";
import { SearchLine } from "@/components/ds/LineInput";
import type { InputDevice, MicGraph, MicStatus } from "@/lib/audio/useMicrophone";
import type { BoothLine } from "@/lib/booth/client";
import { fullName, teamNames, type LiveTeam } from "@/lib/live/board";
import { findPlayers, type FoundPlayer } from "@/lib/live/findPlayer";
import type { LayoutKey, LayoutOption } from "@/lib/live/layouts";
import type { View } from "@/lib/live/prep/place";
import type { Trouble } from "@/lib/live/trouble";
import { cn } from "@/lib/utils";

// =============================================================================
// What every live board sits in (Phase 5, Jed, Dec 3; mockup:
// tag mvp-testrun2-final): the top bar (Turn on
// mic, the sound level, the listening light, the matchup, Boxes | Rows, Full
// screen, "…", End game) and the transcript along the bottom. The storylines
// are ./prep/StoryBoards.tsx. No glass, no blur, no animation: flat surfaces and rules.
// Nothing here is cut off (Jed, Dec 30): the matchup takes two lines, then the
// schools' initials, and a bar with too much to say grows a line.
// =============================================================================

export const TRANSCRIPT_OFF = "Turn on the mic, and the names it hears open their tiles.";
/** Shown when no words have come through for 75 seconds (SPEC; Jed, Dec 3), gone the moment they do. */
export const NOT_HEARING = "Not hearing anything. Check the mic is near you and not muted.";
/** When the browser won't keep the screen awake (useWakeLock: unsupported or denied), the announcer sets the computer instead. */
export const SCREEN_MAY_SLEEP = "This browser can't keep the screen awake. Set your computer to never sleep during the game.";

export const bordered = "min-h-10 border border-edge px-4 text-ink hover:no-underline";

export function TopBar({
  away,
  home,
  neutral,
  mic,
  listening,
  fullScreen,
  menuOpen,
  onMic,
  onFullScreen,
  onMenu,
  onEnd,
  endLabel = "End game",
  menuButton,
  before,
  view = null,
  onView,
  ball = null,
  onBall,
  flipped = false,
  onFlip,
}: {
  away: LiveTeam;
  home: LiveTeam;
  neutral: boolean;
  mic: { status: MicStatus; graph: MicGraph | null };
  /** The mic is on and its words reach the matcher. */
  listening: boolean;
  fullScreen: boolean;
  menuOpen: boolean;
  onMic: () => void;
  onFullScreen: () => void;
  onMenu: () => void;
  onEnd: () => void;
  /** A booth partner leaves the host's game rather than ending it (Dec 6). */
  endLabel?: string;
  menuButton: React.Ref<HTMLButtonElement>;
  /** A button just before End game: the test board's Start game on game day (Jed, Dec 6). */
  before?: React.ReactNode;
  /** The built-in board's view, and its switch (Jed, Dec 22). Null: a board with one look. */
  view?: View | null;
  onView?: (view: View) => void;
  /** Football's tabs (Jed, Dec 23), in the matchup's place: whose offense is up, against the other's defense. Null: a board without them. */
  ball?: "away" | "home" | null;
  onBall?: (side: "away" | "home") => void;
  /** The teams have changed places (Jed, Dec 30), and the button that does it. Without it there's no button. */
  flipped?: boolean;
  onFlip?: () => void;
}) {
  const on = mic.status === "on" || mic.status === "starting";
  return (
    <header className="flex min-h-14 flex-wrap items-center gap-x-3 gap-y-1 border-b border-rule bg-surface px-3">
      <button
        type="button"
        onClick={onMic}
        className={on ? buttonClass("quiet", cn(bordered, "whitespace-nowrap")) : buttonClass("primary", "min-h-10 px-4 whitespace-nowrap")}
      >
        {on ? "Turn off mic" : "Turn on mic"}
      </button>
      <LevelMeter graph={mic.graph} />
      {/* The listening light (SPEC: a visible "Listening" light): filled in the accent and said in words, never color alone. */}
      <span className="flex items-center gap-2 text-body font-medium whitespace-nowrap" role="status" data-listening={listening ? "" : undefined}>
        <span className={cn("size-3.5 rounded-full border-2", listening ? "border-signal bg-signal" : "border-edge bg-surface")} aria-hidden />
        {listening ? "Listening" : "Not listening"}
      </span>
      {ball && onBall ? (
        <Fitted
          role="group"
          aria-label={`${fullName(away)} ${neutral ? "vs." : "at"} ${fullName(home)}: who has the ball`}
          className="flex items-stretch justify-center self-stretch text-body leading-[1.15]"
        >
          <span className="mr-1 self-center text-slate">Ball:</span>
          {(flipped ? [home, away] : [away, home]).map((team, i) => (
            <Fragment key={team.side}>
              {i ? <span className="self-center">{neutral ? "vs." : "at"}</span> : null}
              <button
                type="button"
                aria-pressed={ball === team.side}
                aria-label={`${fullName(team)} ball`}
                aria-keyshortcuts="Tab"
                onClick={() => onBall(team.side)}
                style={ball === team.side ? { borderColor: team.color, color: team.textColor } : undefined}
                className={cn(
                  "min-w-0 border-b-4 px-2 pt-1 font-medium text-balance",
                  ball === team.side ? "bg-page" : "border-transparent text-slate hover:bg-page hover:text-ink",
                )}
              >
                <Name team={team} />
              </button>
            </Fragment>
          ))}
          <kbd className="ml-1 self-center border border-edge px-1.5 font-sans text-body text-slate">Tab</kbd>
        </Fitted>
      ) : (
        <Fitted
          role="heading"
          aria-level={1}
          aria-label={`${fullName(away)} ${neutral ? "vs." : "at"} ${fullName(home)}`}
          className="text-center text-lead leading-[1.15] text-balance"
        >
          <span style={{ color: away.textColor }} className="font-medium">
            <Name team={away} />
          </span>{" "}
          {neutral ? "vs." : "at"}{" "}
          <span style={{ color: home.textColor }} className="font-medium">
            <Name team={home} />
          </span>
        </Fitted>
      )}
      {view && onView ? (
        <div role="group" aria-label="Board view" className="flex shrink-0 border border-edge">
          {(["boxes", "rows"] as const).map((option) => (
            <button
              key={option}
              type="button"
              aria-pressed={view === option}
              onClick={() => onView(option)}
              className={cn("min-h-10 px-3 text-body font-medium", view === option ? "bg-ink text-surface" : "bg-surface text-ink hover:bg-page")}
            >
              {option === "boxes" ? "Boxes" : "Rows"}
            </button>
          ))}
        </div>
      ) : null}
      {onFlip ? (
        <button type="button" onClick={onFlip} aria-pressed={flipped} className={buttonClass("quiet", cn(bordered, "gap-2 whitespace-nowrap"))}>
          <ArrowLeftRight className="size-5" aria-hidden />
          Flip teams
        </button>
      ) : null}
      <button
        type="button"
        onClick={onFullScreen}
        aria-label={fullScreen ? "Exit full screen" : "Full screen"}
        title={fullScreen ? "Exit full screen" : "Full screen"}
        className={buttonClass("quiet", cn(bordered, "gap-2 whitespace-nowrap", onFlip && "max-[1439px]:px-2.5"))}
      >
        {fullScreen ? <Minimize className="size-5" aria-hidden /> : <Maximize className="size-5" aria-hidden />}
        {/* A small laptop's bar has room for the picture and not the words, so the teams' names stay whole. */}
        <span className={cn(onFlip && "max-[1439px]:hidden")}>{fullScreen ? "Exit full screen" : "Full screen"}</span>
      </button>
      <button
        ref={menuButton}
        type="button"
        onClick={onMenu}
        aria-label="More: find a player, audio, refresh info, board layout"
        aria-haspopup="menu"
        aria-expanded={menuOpen}
        className={buttonClass("quiet", cn(bordered, "text-title leading-none", menuOpen && "bg-page"))}
      >
        …
      </button>
      {before}
      <button type="button" onClick={onEnd} className={buttonClass("quiet", cn(bordered, "whitespace-nowrap"))}>
        {endLabel}
      </button>
    </header>
  );
}

/** A team's name, whole or shortened: which one shows is Fitted's data-short. */
function Name({ team }: { team: LiveTeam }) {
  const names = teamNames(team);
  const at = (step: number) => names[Math.min(step, names.length - 1)];
  return (
    <>
      <span className="group-data-[short]/fitted:hidden">{at(0)}</span>
      <span className="hidden group-data-[short=1]/fitted:inline">{at(1)}</span>
      <span className="hidden group-data-[short=2]/fitted:inline">{at(2)}</span>
    </>
  );
}

/** The middle of the top bar: the teams, on one line or two. When two can't hold their names, both go shorter together. */
function Fitted({ className, children, ...rest }: React.ComponentProps<"div">) {
  const box = useRef<HTMLDivElement | null>(null);
  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    const over = () => el.scrollHeight > el.clientHeight + 1 || el.scrollWidth > el.clientWidth + 1;
    const fit = () => {
      el.removeAttribute("data-short");
      for (const step of ["1", "2"]) if (over()) el.setAttribute("data-short", step);
    };
    fit();
    if (typeof ResizeObserver === "undefined") return;
    const watch = new ResizeObserver(fit);
    watch.observe(el);
    // Our own letters can be wider than the stand-in's.
    void document.fonts?.ready.then(fit);
    return () => watch.disconnect();
  }, [children]);
  return (
    <div ref={box} {...rest} className={cn("group/fitted max-h-[3.25rem] min-w-[15rem] flex-1", className)}>
      {children}
    </div>
  );
}

const BARS = 10;
/** Quietest level that lights the first bar, and the loudest (dBFS). */
const FLOOR_DB = -60;
const CEILING_DB = -10;

/**
 * Ten bars showing the room's sound while the mic is on. A requestAnimationFrame
 * loop reads the analyser and writes each bar's data-lit straight to the DOM:
 * no React render per frame. Empty with the mic off.
 */
function LevelMeter({ graph }: { graph: MicGraph | null }) {
  const bars = useRef<(HTMLSpanElement | null)[]>([]);
  const meter = useRef<HTMLSpanElement | null>(null);
  useEffect(() => {
    // Written only when the level changes, so a screen reader isn't told 60 times a second.
    let shown = -1;
    const light = (lit: number) => {
      if (lit === shown) return;
      shown = lit;
      bars.current.forEach((bar, i) => bar?.toggleAttribute("data-lit", i < lit));
      meter.current?.setAttribute("aria-valuenow", String(lit * 10));
    };
    if (!graph) {
      light(0);
      return;
    }
    const samples = new Float32Array(graph.analyser.fftSize);
    let frame = 0;
    const tick = () => {
      graph.analyser.getFloatTimeDomainData(samples);
      let sum = 0;
      for (const s of samples) sum += s * s;
      const db = 20 * Math.log10(Math.sqrt(sum / samples.length) || 1e-9);
      light(Math.max(0, Math.min(BARS, Math.round(((db - FLOOR_DB) / (CEILING_DB - FLOOR_DB)) * BARS))));
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(frame);
      light(0);
    };
  }, [graph]);
  return (
    <span ref={meter} className="flex h-6 items-end gap-0.5" aria-label="Sound level" role="meter" aria-valuenow={0} aria-valuemin={0} aria-valuemax={100}>
      {Array.from({ length: BARS }, (_, i) => (
        <span
          key={i}
          ref={(el) => {
            bars.current[i] = el;
          }}
          className="w-1.5 rounded-sm bg-rule data-[lit]:bg-signal"
          style={{ height: `${30 + i * 7}%` }}
        />
      ))}
    </span>
  );
}

/**
 * The thin line along the bottom. With the mic on, the voice step writes the
 * last words heard straight into [data-heard] (no React render), and after 75
 * seconds of nothing shows [data-not-hearing] in their place, hiding it again
 * the moment words come back.
 */
export function TranscriptBar({
  error,
  trouble = null,
  micOn = false,
  maySleep = false,
  partner = [],
  note = null,
  micNote = null,
  warning = null,
}: {
  error: string | null;
  /** The mic is on and its words aren't getting through (./useTrouble.ts): said in place of the words heard. */
  trouble?: Trouble | null;
  micOn?: boolean;
  maySleep?: boolean;
  /** Each person in the booth with what their mic is doing, "Sam Ortiz joined, mic on", or "Sam Ortiz left" (Jed, Dec 6 and 30): still, at the right end. */
  partner?: readonly BoothLine[];
  /** A still line at the right end: the test board's "Test board: nothing is counted" (Jed, Dec 6). */
  note?: string | null;
  /** Which mic is on, when it isn't the one that was picked. */
  micNote?: string | null;
  /** Something that didn't save, beside the heard words so they stay readable. */
  warning?: string | null;
}) {
  return (
    <footer
      className="flex min-h-11 flex-wrap items-center gap-x-3 gap-y-1 border-t border-rule bg-surface px-3 py-1 text-body leading-snug"
      aria-label="What the mic hears"
    >
      {error ? (
        <p role="alert" className="text-danger">
          {error}
        </p>
      ) : trouble ? (
        <p role={trouble.alert ? "alert" : "status"} className={cn("min-w-[16rem] flex-1", trouble.alert ? "text-danger" : "text-ink")}>
          {trouble.text}
        </p>
      ) : micOn ? (
        <>
          {/* The newest words, whole ones only (./heard.ts). */}
          <p
            data-heard
            className="flex min-w-[16rem] flex-1 justify-end overflow-hidden whitespace-nowrap text-ink [&_mark]:bg-azure-100 [&_mark]:px-1 [&_mark]:font-medium [&_mark]:text-ink"
          />
          <p data-not-hearing hidden role="status" className="flex-1 text-ink">
            {NOT_HEARING}
          </p>
        </>
      ) : (
        <p className="text-slate">{TRANSCRIPT_OFF}</p>
      )}
      {warning ? (
        <p role="alert" className="ml-auto text-danger">
          {warning}
        </p>
      ) : null}
      {micNote ? (
        <p role="status" className="ml-auto text-ink">
          {micNote}
        </p>
      ) : null}
      {maySleep ? <p className="ml-auto text-ink">{SCREEN_MAY_SLEEP}</p> : null}
      {partner.map(({ line, on }, i) => (
        <p key={line} role="status" className={cn("flex items-center gap-2 border-l border-rule pl-3 font-medium", i === 0 && "ml-auto")}>
          {/* The dot is their mic: filled while it's on. */}
          <span className={cn("size-3 shrink-0 rounded-full border-2", on ? "border-signal bg-signal" : "border-edge bg-surface")} aria-hidden />
          {line}
        </p>
      ))}
      {note ? <p className="ml-auto border border-ink px-2 font-medium">{note}</p> : null}
    </footer>
  );
}

const menuItem = "flex min-h-11 w-full items-center gap-3 px-4 text-left text-body hover:bg-page focus-visible:bg-page focus-visible:outline-none";

/**
 * Find a player (SPEC: "saying or searching one opens"): a number or a name,
 * and a press or Enter opens them, with or without the mic. The way by hand to
 * an offensive lineman, who isn't on football's board.
 */
function FindPlayer({ teams, onOpen }: { teams: readonly LiveTeam[]; onOpen: (id: string) => boolean }) {
  const [typed, setTyped] = useState("");
  const [missing, setMissing] = useState<string | null>(null);
  const found = findPlayers(teams, typed);
  const open = (player: FoundPlayer) => {
    if (!onOpen(player.id)) setMissing(`${player.name} isn't on this board.`);
  };
  return (
    <form
      role="search"
      className="px-4 pb-2"
      onSubmit={(event) => {
        event.preventDefault();
        if (found[0]) open(found[0]);
      }}
    >
      <SearchLine
        label="Find a player"
        placeholder="Find a player by name or number"
        autoFocus
        autoComplete="off"
        value={typed}
        onChange={(event) => {
          setTyped(event.target.value);
          setMissing(null);
        }}
      />
      {typed.trim() ? (
        <ul aria-label="Players found" className="-mx-4 pt-1">
          {found.map((player) => (
            <li key={player.id}>
              <button type="button" className={menuItem} onClick={() => open(player)}>
                <span className="w-9 shrink-0 text-right font-medium tabular-nums">{player.jersey}</span>
                <span className="min-w-0 py-1 leading-snug wrap-break-word">
                  {player.name} <span className="text-slate">{player.team}</span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      ) : null}
      {missing || (typed.trim() && found.length === 0) ? (
        <p role="status" className="pt-2 text-body text-slate">
          {missing ?? "Nobody on either team has that name or number."}
        </p>
      ) : null}
    </form>
  );
}

/** The "…" menu: find a player, audio (which mic), refresh info, and the board for this game. A plain panel, no glass. */
export function MoreMenu({
  teams,
  onFind,
  devices,
  labelsHidden,
  deviceId,
  onDevice,
  onRefresh,
  gray,
  onGray,
  removed = 0,
  onPutBack,
  layouts,
  layout,
  onLayout,
  myBoard,
  onClose,
  anchor,
}: {
  /** Both teams as the board has them, for Find a player. */
  teams: readonly LiveTeam[];
  /** Opens a player by hand. False when this board doesn't draw them. */
  onFind: (id: string) => boolean;
  devices: InputDevice[];
  labelsHidden: boolean;
  deviceId: string;
  onDevice: (id: string) => void;
  onRefresh: () => void;
  /** "Gray out what I say" (Jed, Jan 1), and what switches it. */
  gray: boolean;
  onGray: () => void;
  /** How many players and storylines are off this game's board, and what puts them all back. */
  removed?: number;
  onPutBack?: () => void;
  layouts: LayoutOption[];
  layout: LayoutKey;
  onLayout: (key: LayoutKey) => void;
  /** Where "Upload your own board" goes (Jed, Dec 22: here, since most people never see the picker). */
  myBoard: string | null;
  onClose: () => void;
  anchor: React.RefObject<HTMLButtonElement | null>;
}) {
  const panel = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    const away = (event: PointerEvent) => {
      const target = event.target as Node;
      if (!panel.current?.contains(target) && !anchor.current?.contains(target)) onClose();
    };
    const key = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      event.stopPropagation();
      onClose();
      anchor.current?.focus();
    };
    document.addEventListener("pointerdown", away);
    document.addEventListener("keydown", key, true);
    return () => {
      document.removeEventListener("pointerdown", away);
      document.removeEventListener("keydown", key, true);
    };
  }, [onClose, anchor]);

  const item = menuItem;
  // The browser's own default when nothing was picked.
  const current = deviceId || "default";
  return (
    <div ref={panel} className="absolute top-14 right-[8.5rem] z-10 max-h-[calc(100dvh-4rem)] w-[22rem] overflow-y-auto border border-edge bg-surface py-2">
      <FindPlayer teams={teams} onOpen={onFind} />
      <div role="menu" aria-label="More">
        <p className="px-4 pb-1 text-body text-slate">Audio</p>
        {devices.length === 0 || labelsHidden ? (
          <p className="px-4 pb-1 text-body">Turn on the mic to see your microphones.</p>
        ) : (
          devices.map((d) => (
            <button
              key={d.deviceId}
              type="button"
              role="menuitemradio"
              aria-checked={d.deviceId === current}
              className={item}
              onClick={() => {
                onDevice(d.deviceId);
                onClose();
              }}
            >
              <span className="w-5 shrink-0 font-medium">{d.deviceId === current ? "✓" : ""}</span>
              <span className="min-w-0 py-1 leading-snug wrap-break-word">{d.label}</span>
            </button>
          ))
        )}
        <div className="my-2 border-t border-rule" />
        <button
          type="button"
          role="menuitem"
          className={item}
          onClick={() => {
            onRefresh();
            onClose();
          }}
        >
          <span className="w-5" />
          Refresh info
        </button>
        <button type="button" role="menuitemcheckbox" aria-checked={gray} className={item} onClick={onGray}>
          <span className="w-5 shrink-0 font-medium">{gray ? "✓" : ""}</span>
          Gray out what I say
        </button>
        {removed && onPutBack ? (
          <button
            type="button"
            role="menuitem"
            className={item}
            onClick={() => {
              onPutBack();
              onClose();
            }}
          >
            <span className="w-5" />
            Put back {removed} removed
          </button>
        ) : null}
        {layouts.length > 1 ? (
          <>
            <div className="my-2 border-t border-rule" />
            <p className="px-4 pb-1 text-body text-slate">Board for this game</p>
            {layouts.map((l) => (
              <button
                key={l.key}
                type="button"
                role="menuitemradio"
                aria-checked={l.key === layout}
                className={item}
                onClick={() => {
                  onLayout(l.key);
                  onClose();
                }}
              >
                <span className="w-5 font-medium">{l.key === layout ? "✓" : ""}</span>
                {l.name}
              </button>
            ))}
          </>
        ) : null}
        {myBoard ? (
          <>
            <div className="my-2 border-t border-rule" />
            <a role="menuitem" href={myBoard} className={cn(item, "text-ink hover:no-underline")}>
              <span className="w-5" />
              Upload your own board
            </a>
          </>
        ) : null}
      </div>
    </div>
  );
}
