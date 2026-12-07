// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from "vitest";
import { micAnswered, recordMicAnswer } from "@/lib/analytics/track";

// mic_prompt_result is read on the recap page (Dec 6), once per game in this
// browser: reopening or reloading an old recap records nothing more.

const GAME = "11111111-1111-4111-8111-111111111111";
const OTHER = "22222222-2222-4222-8222-222222222222";

function permission(state: PermissionState) {
  const query = vi.fn(async () => ({ state }) as PermissionStatus);
  Object.defineProperty(navigator, "permissions", { value: { query }, configurable: true });
  return query;
}

const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

beforeEach(() => localStorage.clear());

describe("recordMicAnswer", () => {
  it("remembers a game once its answer is read, and asks the browser again only for a new game", async () => {
    const query = permission("granted");
    recordMicAnswer(GAME);
    await settle();
    expect(micAnswered()).toEqual([GAME]);
    recordMicAnswer(GAME);
    await settle();
    expect(query).toHaveBeenCalledTimes(1);
    recordMicAnswer(OTHER);
    await settle();
    expect(query).toHaveBeenCalledTimes(2);
    expect(micAnswered()).toEqual([GAME, OTHER]);
  });

  it("records nothing while the prompt was never answered, so a later visit can still read it", async () => {
    permission("prompt");
    recordMicAnswer(GAME);
    await settle();
    expect(micAnswered()).toEqual([]);
  });

  it("ignores an id that isn't a game's", async () => {
    const query = permission("denied");
    recordMicAnswer("not-a-game");
    await settle();
    expect(query).not.toHaveBeenCalled();
  });
});
