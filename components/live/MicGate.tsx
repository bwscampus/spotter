"use client";

import { useEffect, useEffectEvent, useRef, useState, useSyncExternalStore } from "react";
import { Button } from "@/components/ds/Button";
import { LineTabs } from "@/components/ds/Tabs";
import { APP_NAME } from "@/lib/brand";
import { cn } from "@/lib/utils";

// =============================================================================
// Turning on the mic (SPEC, Live Screen; Jed, Dec 6): before the browser asks
// for the mic, our own short screen says what the mic is for and that audio is
// never stored, with one button, "Turn on my mic". Only that tap makes the
// browser ask. If the mic is blocked, step-by-step pictures for Chrome, Edge
// and Safari, the reader's own browser first. The live board, the partner's
// board, the test board and onboarding's practice step all use it.
//
// A plain panel over the board, like End game's dialog: no glass, no blur, no
// animation (TECH_RULES 2). The pictures are our own drawings of the browser's
// controls, not screenshots.
// =============================================================================

export type MicGateState = "ask" | "blocked";
export type HelpBrowser = "chrome" | "edge" | "safari";

export const MIC_ASK_LINE = `${APP_NAME} listens for player names so it can open the right tile. Audio is processed live and never stored.`;

const BROWSER_LABEL: Record<HelpBrowser, string> = { chrome: "Chrome", edge: "Edge", safari: "Safari" };

/** The bottom bar's line while the mic is blocked: the help says the rest. */
export const MIC_BLOCKED_LINE = "The mic is blocked. Press Turn on mic to see how to allow it.";

/** What the browser says about the mic: "unknown" where it can't say (no Permissions API, or it won't answer for the mic). */
export type MicPermission = "granted" | "prompt" | "denied" | "unknown";

/** True for the mic hook's own words when the browser refused the mic (lib/audio/useMicrophone.ts, which is pinned). */
export function isDeniedError(error: string | null | undefined): boolean {
  return Boolean(error && /permission denied/i.test(error));
}

/** True when the mic picked last time isn't there: another headset today, or none. */
export function isMissingError(error: string | null | undefined): boolean {
  return Boolean(error && /selected input device is not available/i.test(error));
}

/** The mic hook's own words with what to do next (it's pinned, and says "under Audio" for a list that's in the … menu). `menu`: this board has one. */
export function micErrorLine(error: string | null, menu: boolean): string | null {
  const or = menu ? ", or pick another mic in the … menu." : ".";
  if (error && /another app may be holding it/i.test(error))
    return `The mic wouldn't open. Another app may be using it: close that app and turn the mic on again${or}`;
  if (error && /^The microphone could not be opened/i.test(error)) return `The mic wouldn't open. Turn it on again${or}`;
  return error;
}

/** The help's browser from the User-Agent: Edge and Safari as themselves, everything else gets Chrome's steps. */
export function helpBrowserOf(userAgent: string): HelpBrowser {
  if (/\b(Edg|EdgA|EdgiOS)\//.test(userAgent)) return "edge";
  if (!/\b(Chrome|Chromium|CriOS)\//.test(userAgent) && /\bVersion\/[\d.]+.*\bSafari\//.test(userAgent)) return "safari";
  return "chrome";
}

/**
 * What Turn on mic does while the mic is off (SPEC, Live Screen): with
 * permission already given, it turns the mic on; never asked (or the browser
 * can't say, and our screen hasn't shown yet), our own screen first; blocked,
 * the help.
 */
export function gateFor(permission: MicPermission, askedBefore: boolean): MicGateState | null {
  if (permission === "granted") return null;
  if (permission === "denied") return "blocked";
  if (permission === "unknown" && askedBefore) return null;
  return "ask";
}

const noSubscribe = () => () => undefined;

type MicLike = {
  status: "off" | "starting" | "on" | "error";
  error: string | null;
  toggle: () => void;
  /** Opens the same mic again, or the computer's own when that one is gone. */
  restart: () => void;
  activeLabel: string | null;
};

/**
 * The gate for one board: reads the permission (and follows it, so fixing it
 * in the browser's settings closes the help), opens our screen the first time
 * the board shows without permission, and turns the mic on only from a tap
 * (Safari needs the tap for the mic's audio). Nothing here is on the voice path.
 */
export function useMicGate(mic: MicLike, { openAtStart = true, menu = true }: { openAtStart?: boolean; menu?: boolean } = {}) {
  const [permission, setPermission] = useState<MicPermission>("unknown");
  const [gate, setGate] = useState<MicGateState | null>(null);
  const asked = useRef(false);
  // The server has no navigator: Chrome's steps and the site's name until the browser's own are read.
  const browser = useSyncExternalStore(
    noSubscribe,
    () => helpBrowserOf(navigator.userAgent),
    (): HelpBrowser => "chrome",
  );
  const host = useSyncExternalStore(
    noSubscribe,
    () => window.location.host,
    () => "thestatcast.com",
  );

  useEffect(() => {
    let status: PermissionStatus | null = null;
    let alive = true;
    const follow = () => {
      if (!status || !alive) return;
      const next = status.state as MicPermission;
      setPermission(next);
      // Allowed in the browser's settings: the help has done its job.
      if (next !== "denied") setGate((open) => (open === "blocked" ? null : open));
    };
    const first = (state: MicPermission) => {
      setPermission(state);
      if (openAtStart) {
        const opening = gateFor(state, false);
        if (opening) {
          asked.current = opening === "ask";
          setGate(opening);
        }
      }
    };
    if (!navigator.permissions?.query) first("unknown");
    else
      navigator.permissions
        .query({ name: "microphone" as PermissionName })
        .then((answer) => {
          if (!alive) return;
          status = answer;
          answer.addEventListener("change", follow);
          first(answer.state as MicPermission);
        })
        .catch(() => alive && first("unknown"));
    return () => {
      alive = false;
      status?.removeEventListener("change", follow);
    };
  }, [openAtStart]);

  // The browser said no after our screen's tap: the help, in place of a cut-off line.
  // Set while drawing, as React suggests for state that follows a prop: no effect, no second pass.
  const denied = mic.status === "error" && isDeniedError(mic.error);
  const [wasDenied, setWasDenied] = useState(denied);
  if (denied !== wasDenied) {
    setWasDenied(denied);
    if (denied) setGate("blocked");
  }

  // The mic picked last time isn't plugged in: the computer's own is opened instead, and the bar says so.
  const missing = mic.status === "error" && isMissingError(mic.error);
  const { restart } = mic;
  useEffect(() => {
    if (missing) restart();
  }, [missing, restart]);
  // Said until the mic is turned off or another is picked. Set while drawing, like `denied` above.
  const [other, setOther] = useState<"no" | "opening" | "on">("no");
  const nowOther = missing ? "opening" : other === "opening" && mic.status === "starting" ? "opening" : other !== "no" && mic.status === "on" ? "on" : "no";
  if (nowOther !== other) setOther(nowOther);

  const on = mic.status === "on" || mic.status === "starting";
  /** The top bar's Turn on mic / Turn off mic. */
  const onMic = () => {
    if (on) return mic.toggle();
    const opening = denied ? "blocked" : gateFor(permission, asked.current);
    if (!opening) return mic.toggle();
    if (opening === "ask") asked.current = true;
    setGate(opening);
  };
  const turnOn = () => {
    asked.current = true;
    setGate(null);
    if (!on) mic.toggle();
  };
  return {
    gate,
    browser,
    host,
    onMic,
    /** The bottom bar's error: the blocked line in place of the hook's long one. */
    error: mic.status !== "error" || missing ? null : denied ? MIC_BLOCKED_LINE : micErrorLine(mic.error, menu),
    /** A mic other than the one picked is on. */
    note: other === "on" ? `The mic you picked isn't plugged in. Using ${mic.activeLabel ?? "another one"}.` : null,
    panel: gate ? { state: gate, browser, host, onTurnOn: turnOn, onTryAgain: turnOn, onClose: () => setGate(null) } : null,
  };
}

/** The reader's browser first, then the other two. */
export function helpOrder(first: HelpBrowser): HelpBrowser[] {
  return [first, ...(["chrome", "edge", "safari"] as const).filter((b) => b !== first)];
}

export function MicGatePanel({
  state,
  browser,
  onTurnOn,
  onTryAgain,
  onClose,
  host = "thestatcast.com",
  className,
}: {
  state: MicGateState;
  /** The reader's browser: its steps show first. */
  browser: HelpBrowser;
  onTurnOn: () => void;
  onTryAgain: () => void;
  onClose: () => void;
  /** The site's name as the browser shows it in its settings. */
  host?: string;
  className?: string;
}) {
  const panel = useRef<HTMLDivElement | null>(null);
  // Focus moves to the main button when the panel opens or changes, never on the board's other re-renders.
  useEffect(() => {
    panel.current?.querySelector<HTMLElement>("[data-autofocus]")?.focus();
  }, [state]);
  const close = useEffectEvent(() => onClose());
  useEffect(() => {
    const key = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      event.stopPropagation();
      close();
    };
    document.addEventListener("keydown", key, true);
    return () => document.removeEventListener("keydown", key, true);
  }, []);

  return (
    <div className={cn("absolute inset-0 z-20 grid place-items-center bg-ink/40 p-gutter", className)}>
      <div
        ref={panel}
        role="dialog"
        aria-modal="true"
        aria-labelledby="mic-gate-title"
        className={cn("relative border border-edge bg-surface text-ink", state === "ask" ? "w-[34rem] p-8" : "w-[52rem] p-8")}
      >
        <button
          type="button"
          onClick={onClose}
          aria-label="Close"
          className="absolute top-3 right-3 grid size-10 place-items-center text-title leading-none hover:bg-page"
        >
          ×
        </button>
        {state === "ask" ? <Ask onTurnOn={onTurnOn} /> : <Blocked first={browser} host={host} onTryAgain={onTryAgain} />}
      </div>
    </div>
  );
}

function Ask({ onTurnOn }: { onTurnOn: () => void }) {
  return (
    <>
      <MicMark />
      <h2 id="mic-gate-title" className="mt-5 text-heading font-light">
        Turn on your mic
      </h2>
      <p className="mt-3 text-lead">{MIC_ASK_LINE}</p>
      <Button data-autofocus className="mt-8 min-h-14 px-8 text-lead" onClick={onTurnOn}>
        Turn on my mic
      </Button>
    </>
  );
}

function Blocked({ first, host, onTryAgain }: { first: HelpBrowser; host: string; onTryAgain: () => void }) {
  const order = helpOrder(first);
  const [shown, setShown] = useState<HelpBrowser>(first);
  const labels = order.map((b) => BROWSER_LABEL[b]);
  return (
    <>
      <h2 id="mic-gate-title" className="pr-10 text-heading font-light">
        Your browser is blocking the mic
      </h2>
      <p className="mt-2 text-lead text-slate">Allow it for {host}, then come back here. Pick your browser:</p>
      <div className="mt-5">
        <LineTabs options={labels} value={BROWSER_LABEL[shown]} onChange={(label) => setShown(order[labels.indexOf(label)])} label="Your browser" />
      </div>
      <ol className="mt-6 grid grid-cols-3 gap-5">
        {STEPS[shown](host).map((step, i) => (
          <li key={i} className="flex flex-col gap-3">
            <div className="border border-rule bg-page">{step.picture}</div>
            <p className="text-body">
              <span className="mr-1.5 font-medium">{i + 1}.</span>
              {step.text}
            </p>
          </li>
        ))}
      </ol>
      <p className="mt-6 max-w-[60ch] text-body text-slate">{SYSTEM_LINE[shown]}</p>
      <Button data-autofocus className="mt-6 min-h-12 px-8" onClick={onTryAgain}>
        Try again
      </Button>
    </>
  );
}

const SYSTEM_LINE: Record<HelpBrowser, string> = {
  chrome:
    "Still blocked? Your computer may be blocking Chrome. On a Mac: System Settings, Privacy & Security, Microphone, then turn on Chrome. On Windows: Settings, Privacy & security, Microphone.",
  edge: "Still blocked? Your computer may be blocking Edge. On Windows: Settings, Privacy & security, Microphone, then turn on Microsoft Edge. On a Mac: System Settings, Privacy & Security, Microphone.",
  safari: "Still blocked? Your Mac may be blocking Safari: System Settings, Privacy & Security, Microphone, then turn on Safari.",
};

// -----------------------------------------------------------------------------
// The steps and their pictures: simple drawings in the app's own colors.
// -----------------------------------------------------------------------------

type Step = { text: React.ReactNode; picture: React.ReactNode };

const STEPS: Record<HelpBrowser, (host: string) => Step[]> = {
  chrome: (host) => [
    { text: <>Click the icon just left of {host} in the address bar.</>, picture: <AddressBar host={host} icon="tune" /> },
    { text: <>Turn Microphone on.</>, picture: <SitePopup control="switch" /> },
    { text: <>Come back here and press Try again.</>, picture: <TryAgainPicture /> },
  ],
  edge: (host) => [
    { text: <>Click the lock just left of {host} in the address bar.</>, picture: <AddressBar host={host} icon="lock" /> },
    { text: <>Under Permissions for this site, set Microphone to Allow.</>, picture: <SitePopup control="allow" /> },
    { text: <>Come back here and press Try again.</>, picture: <TryAgainPicture /> },
  ],
  safari: (host) => [
    { text: <>In the menu bar, click Safari, then Settings for {host}.</>, picture: <SafariMenu host={host} /> },
    { text: <>Set Microphone to Allow.</>, picture: <SitePopup control="allow" /> },
    { text: <>Come back here and press Try again.</>, picture: <TryAgainPicture /> },
  ],
};

const svg = "block h-auto w-full";
const INK = "var(--sc-ink)";
const SLATE = "var(--sc-slate)";
const RULE = "var(--sc-rule)";
const SURFACE = "var(--sc-surface)";
const SIGNAL = "var(--sc-signal)";
const AZURE = "var(--sc-azure)";

/** A ring around the thing to click. */
function Ring({ cx, cy, r }: { cx: number; cy: number; r: number }) {
  return <circle cx={cx} cy={cy} r={r} fill="none" stroke={SIGNAL} strokeWidth={3} />;
}

function AddressBar({ host, icon }: { host: string; icon: "tune" | "lock" }) {
  return (
    <svg viewBox="0 0 240 120" className={svg} role="img" aria-label={`The address bar, with the ${icon === "lock" ? "lock" : "site"} icon circled`}>
      <rect x={0} y={0} width={240} height={34} fill={RULE} />
      <circle cx={14} cy={17} r={4} fill={SURFACE} />
      <circle cx={28} cy={17} r={4} fill={SURFACE} />
      <circle cx={42} cy={17} r={4} fill={SURFACE} />
      <rect x={12} y={48} width={216} height={30} rx={15} fill={SURFACE} stroke={RULE} />
      {icon === "tune" ? (
        <g stroke={INK} strokeWidth={1.8} strokeLinecap="round">
          <line x1={26} y1={58} x2={40} y2={58} />
          <line x1={26} y1={68} x2={40} y2={68} />
          <circle cx={31} cy={58} r={2.6} fill={SURFACE} />
          <circle cx={36} cy={68} r={2.6} fill={SURFACE} />
        </g>
      ) : (
        <g fill="none" stroke={INK} strokeWidth={1.8}>
          <rect x={27} y={60} width={12} height={10} rx={1.5} fill={INK} />
          <path d="M29.5 60v-3a3.5 3.5 0 0 1 7 0v3" />
        </g>
      )}
      <Ring cx={33} cy={63} r={13} />
      <text x={52} y={68} fontSize={13} fill={INK} fontFamily="inherit">
        {host}
      </text>
      <rect x={12} y={92} width={150} height={8} rx={4} fill={RULE} />
    </svg>
  );
}

function SitePopup({ control }: { control: "switch" | "allow" }) {
  return (
    <svg viewBox="0 0 240 120" className={svg} role="img" aria-label={control === "switch" ? "Microphone with its switch on" : "Microphone set to Allow"}>
      <rect x={18} y={10} width={204} height={100} rx={8} fill={SURFACE} stroke={RULE} />
      <rect x={32} y={24} width={90} height={8} rx={4} fill={RULE} />
      <g stroke={INK} strokeWidth={1.8} fill="none" strokeLinecap="round">
        <rect x={36} y={52} width={8} height={14} rx={4} />
        <path d="M32 61a8 8 0 0 0 16 0M40 69v5" />
      </g>
      <text x={56} y={66} fontSize={13} fill={INK} fontFamily="inherit">
        Microphone
      </text>
      {control === "switch" ? (
        <>
          <rect x={168} y={52} width={34} height={18} rx={9} fill={AZURE} />
          <circle cx={193} cy={61} r={6.5} fill={SURFACE} />
          <Ring cx={185} cy={61} r={24} />
        </>
      ) : (
        <>
          <rect x={150} y={50} width={58} height={22} rx={4} fill={SURFACE} stroke={INK} />
          <text x={160} y={65} fontSize={12} fill={INK} fontFamily="inherit">
            Allow
          </text>
          <path d="M196 58l4 4 4-4" stroke={INK} strokeWidth={1.6} fill="none" />
          <Ring cx={179} cy={61} r={33} />
        </>
      )}
      <rect x={32} y={88} width={120} height={8} rx={4} fill={RULE} />
    </svg>
  );
}

function SafariMenu({ host }: { host: string }) {
  return (
    <svg viewBox="0 0 240 120" className={svg} role="img" aria-label={`The Safari menu open, with Settings for ${host} circled`}>
      <rect x={0} y={0} width={240} height={22} fill={RULE} />
      <text x={12} y={15} fontSize={12} fontWeight={600} fill={INK} fontFamily="inherit">
        Safari
      </text>
      <text x={58} y={15} fontSize={12} fill={SLATE} fontFamily="inherit">
        File
      </text>
      <text x={88} y={15} fontSize={12} fill={SLATE} fontFamily="inherit">
        Edit
      </text>
      <rect x={6} y={24} width={190} height={88} rx={6} fill={SURFACE} stroke={RULE} />
      <rect x={18} y={36} width={80} height={7} rx={3.5} fill={RULE} />
      <rect x={18} y={52} width={110} height={7} rx={3.5} fill={RULE} />
      <rect x={12} y={66} width={178} height={20} rx={4} fill={AZURE} />
      <text x={20} y={80} fontSize={11} fill="var(--sc-on-azure)" fontFamily="inherit">
        Settings for {host}…
      </text>
      <rect x={18} y={96} width={90} height={7} rx={3.5} fill={RULE} />
      <rect x={8} y={63} width={186} height={26} rx={6} fill="none" stroke={SIGNAL} strokeWidth={3} />
    </svg>
  );
}

function TryAgainPicture() {
  return (
    <svg viewBox="0 0 240 120" className={svg} role="img" aria-label="The Try again button on this screen">
      <rect x={18} y={14} width={204} height={92} fill={SURFACE} stroke={RULE} />
      <rect x={34} y={30} width={130} height={10} rx={5} fill={RULE} />
      <rect x={34} y={48} width={160} height={7} rx={3.5} fill={RULE} />
      <rect x={34} y={68} width={84} height={24} rx={12} fill={AZURE} />
      <text x={48} y={84} fontSize={11.5} fill="var(--sc-on-azure)" fontFamily="inherit">
        Try again
      </text>
      <rect x={30} y={64} width={92} height={32} rx={16} fill="none" stroke={SIGNAL} strokeWidth={3} />
    </svg>
  );
}

/** A plain mic drawing at the top of the ask screen. */
function MicMark() {
  return (
    <svg viewBox="0 0 48 48" className="size-12" aria-hidden>
      <rect x={17} y={6} width={14} height={24} rx={7} fill="var(--sc-azure)" />
      <path d="M11 23a13 13 0 0 0 26 0M24 36v6M17 42h14" stroke="var(--sc-ink)" strokeWidth={2.4} fill="none" strokeLinecap="round" />
    </svg>
  );
}
