import { APP_NAME } from "@/lib/brand";

// =============================================================================
// Messages shared between the server and the screen.
//
// Anything a user can read says what to do in plain words. Setup problems that
// only Spotter's operator can fix (a missing or rejected key, a model name)
// show OUR_SIDE_MESSAGE; the detail goes to the server's own log and nowhere
// else.
// =============================================================================

/** What a user sees when something went wrong that only Spotter's operator can fix. */
export const OUR_SIDE_MESSAGE =
  "Something went wrong on our side. Try again in a few minutes, and if it keeps happening write to thespottercommunications@gmail.com.";

/**
 * Speech recognition could not start in this browser: the audio module that
 * sends the mic to it would not load. Shown as it is, because it is the one
 * failure the user can fix, by changing browser.
 */
export const AUDIO_CAPTURE_FAILED_MESSAGE = `This browser could not start sending audio. Open ${APP_NAME} in Chrome or Edge on a laptop.`;

/**
 * SERVER CONSOLE ONLY: logged whenever DEEPGRAM_API_KEY is absent or empty.
 * The browser never shows it: the live screen says so in its own words
 * (lib/live/trouble.ts).
 */
export const MISSING_KEY_MESSAGE = "No Deepgram API key found. Add DEEPGRAM_API_KEY to Railway's variables (or .env.local on a laptop) and redeploy.";
