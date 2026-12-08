// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from "vitest";
import { createNotice } from "@/components/live/notice";

// "Not hearing anything" takes the heard line's place in the transcript bar and
// gives it back (SPEC: 75 seconds). What it says is showing is what's on screen.

const heard = () => document.querySelector<HTMLElement>("[data-heard]")!;
const note = () => document.querySelector<HTMLElement>("[data-not-hearing]")!;

beforeEach(() => {
  document.body.innerHTML = `<div data-live-board><footer><p data-heard>words</p><p data-not-hearing hidden>Not hearing anything.</p></footer></div>`;
});

describe("createNotice", () => {
  it("shows the notice in place of the heard line, and gives the line back", () => {
    const notice = createNotice(() => document);
    notice.set(true);
    expect([notice.shown, note().hidden, heard().hidden]).toEqual([true, false, true]);
    notice.set(false);
    expect([notice.shown, note().hidden, heard().hidden]).toEqual([false, true, false]);
  });

  it("never says it's gone while it's still on screen (it stuck after a reconnect)", () => {
    const notice = createNotice(() => document);
    notice.set(true);
    // What the listening effect does when the stream drops: hides it, not only forgets it.
    notice.set(false);
    expect(note().hidden).toBe(true);
    expect(heard().hidden).toBe(false);
  });
});
