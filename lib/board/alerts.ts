// =============================================================================
// The one alert strip under the board's top bar (docs/DESIGN_HANDOFF.md,
// X-Alerts). Several things can be wrong at once; only the most important one
// shows. Amber is a problem, paper is information. Nothing here moves.
// =============================================================================

export type AlertKind =
  | "no_key"
  | "offline"
  | "mic_error"
  | "failed"
  | "reconnecting"
  | "not_hearing"
  | "quiet"
  | "idle"
  | "not_listening"
  | "full_screen"
  | "removed"
  | "partner_in"
  | "partner_out"
  | "roster"
  | "guest"
  | "sleep";

/** Most important first. The order in the handoff, with today's extra states put beside their nearest neighbour. */
export const ALERT_ORDER: readonly AlertKind[] = [
  "no_key",
  "offline",
  "mic_error",
  "failed",
  "reconnecting",
  "not_hearing",
  "quiet",
  "idle",
  "not_listening",
  "full_screen",
  "removed",
  "partner_in",
  "partner_out",
  "roster",
  "guest",
  "sleep",
];

export type AlertAction = "mic" | "listen" | "full_screen" | "leave_booth";

export interface BoardAlert {
  kind: AlertKind;
  /** Amber for a problem, ink for information. */
  tone: "amber" | "ink";
  /** One character in the square at the start. */
  icon: string;
  head: string;
  body: string;
  action?: { label: string; does: AlertAction };
  /** Can be closed with ×. A problem that is still true can't. */
  canHide: boolean;
}

/** The alert to show: the first one, by ALERT_ORDER, that is active and has not been closed. */
export function pickAlert(active: readonly BoardAlert[], hidden: ReadonlySet<AlertKind>): BoardAlert | null {
  for (const kind of ALERT_ORDER) {
    const alert = active.find((each) => each.kind === kind);
    if (alert && !(alert.canHide && hidden.has(kind))) return alert;
  }
  return null;
}

// The copy, word for word from the handoff where the handoff has it.

export const ALERTS = {
  noKey: (): BoardAlert => ({
    kind: "no_key",
    tone: "amber",
    icon: "!",
    head: "Voice is off.",
    body: "Speech recognition is not available right now. Tapping a name still opens his box.",
    canHide: false,
  }),
  offline: (): BoardAlert => ({
    kind: "offline",
    tone: "amber",
    icon: "!",
    head: "No internet.",
    body: "Voice is paused. Tap any name to open his box. Voice comes back on its own.",
    canHide: false,
  }),
  micError: (): BoardAlert => ({
    kind: "mic_error",
    tone: "amber",
    icon: "!",
    head: "Mic disconnected.",
    body: "Plug it back in or pick another mic. Tapping a name still opens his box.",
    action: { label: "Choose mic", does: "mic" },
    canHide: false,
  }),
  failed: (why: string): BoardAlert => ({ kind: "failed", tone: "amber", icon: "!", head: "Voice stopped.", body: why, canHide: false }),
  reconnecting: (): BoardAlert => ({
    kind: "reconnecting",
    tone: "amber",
    icon: "!",
    head: "Mic disconnected. Reconnecting…",
    body: "The board still works: click any player to open him.",
    canHide: false,
  }),
  notHearing: (why: string): BoardAlert => ({
    kind: "not_hearing",
    tone: "amber",
    icon: "!",
    head: "Not hearing you.",
    body: `${why} Reconnecting. Tapping a name still opens his box.`,
    canHide: false,
  }),
  quiet: (): BoardAlert => ({
    kind: "quiet",
    tone: "amber",
    icon: "!",
    head: "Too quiet to hear names.",
    body: "Move the laptop closer to the TV or turn up the mic input volume.",
    action: { label: "Mic settings", does: "mic" },
    canHide: false,
  }),
  idle: (why: string): BoardAlert => ({
    kind: "idle",
    tone: "ink",
    icon: "■",
    head: "Not listening.",
    body: why,
    action: { label: "Start listening", does: "listen" },
    canHide: false,
  }),
  notListening: (): BoardAlert => ({
    kind: "not_listening",
    tone: "ink",
    icon: "■",
    head: "Not listening.",
    body: "Press Start listening so names open boxes. Tapping still works.",
    action: { label: "Start listening", does: "listen" },
    canHide: false,
  }),
  fullScreen: (): BoardAlert => ({
    kind: "full_screen",
    tone: "ink",
    icon: "i",
    head: "You left full screen.",
    body: "Your tabs and address bar are showing.",
    action: { label: "Go full screen", does: "full_screen" },
    canHide: true,
  }),
  removed: (): BoardAlert => ({
    kind: "removed",
    tone: "ink",
    icon: "−",
    head: "The host took you out of the booth.",
    body: "Your mic keeps calling on its own.",
    canHide: true,
  }),
  partnerIn: (name: string): BoardAlert => ({
    kind: "partner_in",
    tone: "ink",
    icon: "+",
    head: `${name} joined the booth.`,
    body: "Both mics are on. Either voice opens boxes on both screens.",
    canHide: true,
  }),
  partnerOut: (name: string): BoardAlert => ({
    kind: "partner_out",
    tone: "ink",
    icon: "−",
    head: `${name} left the booth.`,
    body: "Your mic keeps calling on its own.",
    canHide: true,
  }),
  roster: (count: number): BoardAlert => ({
    kind: "roster",
    tone: "ink",
    icon: "i",
    head: "Rosters updated.",
    body: count === 1 ? "1 player changed. The board and the Roster tab show the new roster." : `${count} players changed. The board and the Roster tab show the new rosters.`,
    canHide: true,
  }),
  guest: (host: string): BoardAlert => ({
    kind: "guest",
    tone: "ink",
    icon: "+",
    head: `Joined ${host} game · both mics on.`,
    body: "Your voice and the host's both open boxes.",
    canHide: true,
  }),
  sleep: (): BoardAlert => ({
    kind: "sleep",
    tone: "amber",
    icon: "i",
    head: "Screen may sleep.",
    body: "Set this computer to never sleep while you call.",
    canHide: true,
  }),
};
