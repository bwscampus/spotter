import { describe, expect, it } from "vitest";
import { troubleOf } from "@/lib/live/trouble";
import { AUDIO_CAPTURE_FAILED_MESSAGE } from "@/lib/messages";
import { SIGNED_OUT_NOTE, USAGE_MESSAGES } from "@/lib/usage/limits";

// What the bottom bar says while the mic is on and its words aren't getting through.

const HAND = "You can still open players by clicking them.";
const retry = (reason: string) => troubleOf({ status: "reconnecting", attempt: 1, reason });

describe("troubleOf", () => {
  it("says nothing while listening", () => expect(troubleOf({ status: "open" })).toBeNull());

  it("says a dropped connection is being tried again, however it dropped", () => {
    for (const reason of ["Connection lost", "Network offline", "Closed by Deepgram (code 1011: NET-0001)", "Token request failed: Failed to fetch"])
      expect(retry(reason)).toEqual({ text: `The connection dropped. Trying again on its own. ${HAND}`, alert: false });
  });

  it("tells someone signed out to sign in, and passes on a daily limit", () => {
    expect(retry(`Token request failed: ${SIGNED_OUT_NOTE}`)?.text).toMatch(/^You've been signed out, so the mic isn't listening\. Sign in again in a new tab/);
    expect(retry(`Token request failed: ${USAGE_MESSAGES.daily_cap}`)?.text).toBe(`${USAGE_MESSAGES.daily_cap} ${HAND}`);
  });

  it("never shows our own setup notes, and shows the one failure a different browser fixes", () => {
    const ours = troubleOf({ status: "failed", reason: "Deepgram rejected the API key (401). Check DEEPGRAM_API_KEY in .env.local and restart." });
    expect(ours).toEqual({ text: expect.not.stringMatching(/key|env|Deepgram/i), alert: true });
    expect(troubleOf({ status: "failed", reason: AUDIO_CAPTURE_FAILED_MESSAGE })?.text).toContain(AUDIO_CAPTURE_FAILED_MESSAGE);
  });

  it("says what still works where it's shown", () =>
    expect(troubleOf({ status: "connecting" }, "Skip goes on without it.")?.text).toBe("Still connecting. Skip goes on without it."));
});
