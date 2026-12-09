"use client";

import { Maximize, Minimize } from "lucide-react";
import { useEffect, useRef } from "react";
import { buttonClass } from "@/components/ds/Button";
import type { InputDevice, MicGraph, MicStatus } from "@/lib/audio/useMicrophone";
import { fullName, type LiveTeam } from "@/lib/live/board";
import type { LayoutKey, LayoutOption } from "@/lib/live/layouts";
import type { LiveStory } from "@/lib/storylines/types";
import { cn } from "@/lib/utils";
import { fitStories } from "./stories";

// =============================================================================
// What every live board sits in (Phase 5, Jed, Dec 3; mockup:
// app/dev/styleguide/live-board/board/BoardFrame.tsx): the top bar (Turn on
// mic, the sound level, the listening light, the matchup, Full screen, "…",
// End game), the left column with each team's coach, storylines and schedule
// (each shown only when the team has it), and the transcript along the
// bottom. No glass, no blur, no animation: flat surfaces and rules.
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
}) {
  const on = mic.status === "on" || mic.status === "starting";
  return (
    <header className="flex h-14 items-center gap-3 border-b border-rule bg-surface px-3">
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
      <p className="mx-auto min-w-0 truncate text-lead">
        <span style={{ color: away.textColor }} className="font-medium">
          {fullName(away)}
        </span>{" "}
        {neutral ? "vs." : "at"}{" "}
        <span style={{ color: home.textColor }} className="font-medium">
          {fullName(home)}
        </span>
      </p>
      <button type="button" onClick={onFullScreen} className={buttonClass("quiet", cn(bordered, "gap-2 whitespace-nowrap"))}>
        {fullScreen ? <Minimize className="size-5" aria-hidden /> : <Maximize className="size-5" aria-hidden />}
        {fullScreen ? "Exit full screen" : "Full screen"}
      </button>
      <button
        ref={menuButton}
        type="button"
        onClick={onMenu}
        aria-label="More: audio, refresh info, board layout"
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

/** A team's storylines in the left column (Jed, Dec 4): headlines in large type, whole lines only, lit while their player's tile is open. */
function Stories({ stories }: { stories: readonly LiveStory[] }) {
  return (
    <ul
      data-stories
      className="flex min-h-0 shrink flex-col flex-wrap content-start overflow-hidden border-b border-rule py-1 before:h-0 before:w-full before:shrink-0"
    >
      {stories.map((story, i) => (
        <li
          key={story.key}
          data-story
          data-check="story"
          data-story-player={story.playerId ?? undefined}
          style={{ order: i * 2 }}
          className="w-full shrink-0 px-2 py-1 text-lead leading-snug font-medium data-lit:bg-azure-50 data-lit:font-semibold data-lit:shadow-[inset_0.3rem_0_0_var(--sc-signal)]"
        >
          {story.headline}
        </li>
      ))}
    </ul>
  );
}

export function LeftColumn({
  teams,
  stories,
}: {
  teams: LiveTeam[];
  /** The game's pinned storylines per side (lib/storylines); else the teams' own. */
  stories?: Record<"home" | "away", readonly LiveStory[]>;
}) {
  const aside = useRef<HTMLElement | null>(null);
  // What fits is measured whenever the column or a storyline changes size (a
  // lit one is semibold and may wrap to another line), never on the voice path.
  useEffect(() => {
    const root = aside.current;
    if (!root) return;
    const observer = new ResizeObserver(() => fitStories(root));
    observer.observe(root);
    for (const item of root.querySelectorAll("[data-stories] > [data-story]")) observer.observe(item);
    fitStories(root);
    return () => observer.disconnect();
  }, [stories]);
  return (
    <aside ref={aside} className="flex min-h-0 flex-col gap-2 overflow-hidden" aria-label="Storylines and schedules">
      {teams.map((team) => {
        const league = team.numbers.find((n) => n.label === "League")?.value;
        const own = stories ? stories[team.side] : team.storylines.map((line, i) => ({ key: `team:${i}`, headline: line, playerId: null }));
        return (
          <section
            key={team.side}
            className="flex min-h-0 flex-1 flex-col overflow-hidden border border-rule bg-surface"
            aria-label={`${team.mascot || team.school}: ${own.length ? "storylines and " : ""}schedule`}
          >
            <h2
              className="flex shrink-0 items-baseline justify-between gap-2 px-2 py-1 text-lead font-medium"
              style={{ background: team.color, color: team.onColor }}
            >
              <span className="truncate">{team.mascot || team.school}</span>
              {team.record ? (
                <span className="text-body whitespace-nowrap">
                  {team.record}
                  {league ? ` (${league})` : ""}
                </span>
              ) : null}
            </h2>
            {team.coach ? <p className="shrink-0 truncate border-b border-rule px-2 text-body text-slate">Coach {team.coach}</p> : null}
            {/* Shown only when there are storylines (Jed, Dec 3: "the name of the game is dynamic"). */}
            {own.length ? <Stories stories={own} /> : null}
            {/* As many games as fit: a game that doesn't fit wraps into a hidden second column, never half shown. */}
            {team.results.length ? (
              <ol className="flex min-h-0 flex-1 flex-col flex-wrap content-start overflow-hidden text-body leading-tight">
                {team.results.map((g, i) => (
                  <li key={i} className={cn("grid w-full grid-cols-[2.6rem_minmax(0,1fr)_auto] gap-x-1 px-2 py-px", g.today && "font-medium")}>
                    <span className="text-slate tabular-nums">{g.date}</span>
                    <span className="truncate">
                      {g.site === "at" ? "@ " : ""}
                      {g.opponent}
                    </span>
                    <span className="text-right tabular-nums">{g.result ?? ""}</span>
                  </li>
                ))}
              </ol>
            ) : null}
          </section>
        );
      })}
    </aside>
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
  micOn = false,
  maySleep = false,
  partner = null,
  note = null,
}: {
  error: string | null;
  micOn?: boolean;
  maySleep?: boolean;
  /** "Sam Ortiz joined: both mics on" or "Sam Ortiz left" (Jed, Dec 6): still, at the right end. */
  partner?: { line: string; on: boolean } | null;
  /** A still line at the right end: the test board's "Test board: nothing is counted" (Jed, Dec 6). */
  note?: string | null;
}) {
  return (
    <footer className="flex h-11 items-center gap-3 border-t border-rule bg-surface px-3" aria-label="What the mic hears">
      {error ? (
        <p role="alert" className="min-w-0 truncate text-body text-danger">
          {error}
        </p>
      ) : micOn ? (
        <>
          {/* Clipped from the left, so the newest words stay in view. */}
          <p
            data-heard
            className="flex min-w-0 flex-1 justify-end overflow-hidden text-body whitespace-nowrap text-ink [&_mark]:bg-azure-100 [&_mark]:px-1 [&_mark]:font-medium [&_mark]:text-ink"
          />
          <p data-not-hearing hidden role="status" className="min-w-0 flex-1 truncate text-body text-ink">
            {NOT_HEARING}
          </p>
        </>
      ) : (
        <p className="min-w-0 truncate text-body text-slate">{TRANSCRIPT_OFF}</p>
      )}
      {maySleep ? <p className="ml-auto min-w-0 shrink truncate text-body text-ink">{SCREEN_MAY_SLEEP}</p> : null}
      {partner ? (
        <p role="status" className="ml-auto flex shrink-0 items-center gap-2 border-l border-rule pl-3 text-body font-medium whitespace-nowrap">
          <span className={cn("size-3 rounded-full border-2", partner.on ? "border-signal bg-signal" : "border-edge bg-surface")} aria-hidden />
          {partner.line}
        </p>
      ) : null}
      {note ? <p className="ml-auto shrink-0 border border-ink px-2 text-body font-medium whitespace-nowrap">{note}</p> : null}
    </footer>
  );
}

/** The "…" menu: audio (which mic), refresh info, and the board for this game. A plain panel, no glass. */
export function MoreMenu({
  devices,
  labelsHidden,
  deviceId,
  onDevice,
  onRefresh,
  layouts,
  layout,
  onLayout,
  onClose,
  anchor,
}: {
  devices: InputDevice[];
  labelsHidden: boolean;
  deviceId: string;
  onDevice: (id: string) => void;
  onRefresh: () => void;
  layouts: LayoutOption[];
  layout: LayoutKey;
  onLayout: (key: LayoutKey) => void;
  onClose: () => void;
  anchor: React.RefObject<HTMLButtonElement | null>;
}) {
  const panel = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    panel.current?.querySelector<HTMLElement>("[role^=menuitem]")?.focus();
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

  const item = "flex min-h-11 w-full items-center gap-3 px-4 text-left text-body hover:bg-page focus-visible:bg-page focus-visible:outline-none";
  // The browser's own default when nothing was picked.
  const current = deviceId || "default";
  return (
    <div ref={panel} role="menu" aria-label="More" className="absolute top-14 right-[8.5rem] z-10 w-[22rem] border border-edge bg-surface py-2">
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
            <span className="w-5 font-medium">{d.deviceId === current ? "✓" : ""}</span>
            <span className="truncate">{d.label}</span>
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
    </div>
  );
}
