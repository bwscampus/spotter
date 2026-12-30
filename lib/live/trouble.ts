import type { ConnectionState } from "@/lib/deepgram/DeepgramStream";
import { AUDIO_CAPTURE_FAILED_MESSAGE } from "@/lib/messages";
import { SIGNED_OUT_NOTE, SWITCHED_OFF_NOTE, USAGE_MESSAGES, VERIFY_NOTE } from "@/lib/usage/limits";

// =============================================================================
// What the bottom bar says when the mic is on and nothing it hears is getting
// through. The stream keeps its own reasons, some of them setup notes for us
// (lib/deepgram/DeepgramStream.ts): only the ones an announcer can do something
// about are shown, and the rest is said in plain words. Every line ends with
// what still works meanwhile.
// =============================================================================

export type Trouble = {
  text: string;
  /** It won't fix itself. */
  alert: boolean;
};

/** TUNING: how long listening is down before the bar says so. Most reconnects are quicker. */
export const TROUBLE_AFTER_MS = 1500;

const BY_HAND = "You can still open players by clicking them.";

/** Refusals written for the person reading them, said as they are. */
const AS_WRITTEN = [SWITCHED_OFF_NOTE, VERIFY_NOTE, USAGE_MESSAGES.daily_cap, USAGE_MESSAGES.global_cap];

/** `meanwhile`: what the reader can do until it's back. */
export function troubleOf(state: ConnectionState, meanwhile = BY_HAND): Trouble | null {
  const made = (text: string, alert = false): Trouble => ({ text: `${text} ${meanwhile}`, alert });
  if (state.status === "open") return null;
  if (state.status === "failed")
    return state.reason === AUDIO_CAPTURE_FAILED_MESSAGE
      ? made(state.reason, true)
      : made("The mic can't listen right now. It's a problem on our side: turn the mic off and on to try again.", true);
  if (state.status !== "reconnecting") return made("Still connecting.");
  if (state.reason.includes(SIGNED_OUT_NOTE))
    return made("You've been signed out, so the mic isn't listening. Sign in again in a new tab and it picks up on its own.");
  const written = AS_WRITTEN.find((note) => state.reason.includes(note));
  return made(written ?? "The connection dropped. Trying again on its own.");
}
