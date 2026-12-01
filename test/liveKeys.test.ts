import { describe, expect, it } from "vitest";
import { FLIP_KEY_DEBOUNCE_MS, INITIAL_KEY_STATE, reduceLiveKey, TAKEDOWN_DEBOUNCE_MS, type LiveKeyPress } from "@/lib/keys";

// The board's keys (Jed, Nov 30): X closes the newest open box, 2 the second
// newest, 3 the oldest. Tab flips football's possession. Held keys, doubled
// presses and typing never do anything. The old keys 1, S and P are gone.

const press = (key: string, now = 10_000, extra: Partial<LiveKeyPress> = {}): LiveKeyPress => ({
  key,
  repeat: false,
  modifier: false,
  textEntry: false,
  now,
  ...extra,
});

describe("closing a box", () => {
  it("X closes the newest box, which is slot 0", () => {
    expect(reduceLiveKey(INITIAL_KEY_STATE, press("x")).action).toEqual({ type: "removeCard", key: "x", slot: 0 });
  });

  it("an uppercase X means the same", () => {
    expect(reduceLiveKey(INITIAL_KEY_STATE, press("X")).action).toEqual({ type: "removeCard", key: "x", slot: 0 });
  });

  it("2 closes the second newest and 3 the oldest", () => {
    expect(reduceLiveKey(INITIAL_KEY_STATE, press("2")).action).toEqual({ type: "removeCard", key: "2", slot: 1 });
    expect(reduceLiveKey(INITIAL_KEY_STATE, press("3")).action).toEqual({ type: "removeCard", key: "3", slot: 2 });
  });

  it("claims the key so the page does not also act on it", () => {
    expect(reduceLiveKey(INITIAL_KEY_STATE, press("x")).handled).toBe(true);
  });

  it("a held key is one press", () => {
    const result = reduceLiveKey(INITIAL_KEY_STATE, press("x", 10_000, { repeat: true }));
    expect(result.action.type).toBe("none");
  });

  it("two presses closer than the debounce are one", () => {
    const first = reduceLiveKey(INITIAL_KEY_STATE, press("x", 10_000));
    const second = reduceLiveKey(first.state, press("x", 10_000 + TAKEDOWN_DEBOUNCE_MS - 1));
    expect(second.action.type).toBe("none");
    expect(second.handled).toBe(true);
    const third = reduceLiveKey(first.state, press("x", 10_000 + TAKEDOWN_DEBOUNCE_MS));
    expect(third.action.type).toBe("removeCard");
  });

  it("never while typing, and never with Cmd, Ctrl or Alt held", () => {
    expect(reduceLiveKey(INITIAL_KEY_STATE, press("x", 10_000, { textEntry: true })).handled).toBe(false);
    expect(reduceLiveKey(INITIAL_KEY_STATE, press("x", 10_000, { modifier: true })).handled).toBe(false);
  });
});

describe("the old keys are gone", () => {
  it("1, S and P are not the board's: the page keeps them", () => {
    for (const key of ["1", "s", "S", "p", "P"]) {
      const result = reduceLiveKey(INITIAL_KEY_STATE, press(key, 10_000, { flipKey: true }));
      expect(result.action.type, key).toBe("none");
      expect(result.handled, key).toBe(false);
    }
  });
});

describe("Tab flips possession", () => {
  it("only when the live screen says Tab is the board's", () => {
    expect(reduceLiveKey(INITIAL_KEY_STATE, press("Tab", 10_000, { flipKey: true })).action).toEqual({ type: "flip" });
    // Basketball, another tab showing, or a menu open: Tab stays the browser's, and moves the focus.
    const off = reduceLiveKey(INITIAL_KEY_STATE, press("Tab"));
    expect(off.action.type).toBe("none");
    expect(off.handled).toBe(false);
  });

  it("Shift+Tab always stays the browser's, so a keyboard can still move backwards", () => {
    const result = reduceLiveKey(INITIAL_KEY_STATE, press("Tab", 10_000, { flipKey: true, shift: true }));
    expect(result.handled).toBe(false);
  });

  it("a bounced key flips once, not there and back", () => {
    const first = reduceLiveKey(INITIAL_KEY_STATE, press("Tab", 10_000, { flipKey: true }));
    const second = reduceLiveKey(first.state, press("Tab", 10_000 + FLIP_KEY_DEBOUNCE_MS - 1, { flipKey: true }));
    expect(second.action.type).toBe("none");
    expect(second.handled).toBe(true);
  });

  it("is not held up by a box that was just closed", () => {
    const closed = reduceLiveKey(INITIAL_KEY_STATE, press("x", 10_000));
    expect(reduceLiveKey(closed.state, press("Tab", 10_010, { flipKey: true })).action).toEqual({ type: "flip" });
  });

  it("never while typing", () => {
    expect(reduceLiveKey(INITIAL_KEY_STATE, press("Tab", 10_000, { flipKey: true, textEntry: true })).handled).toBe(false);
  });
});
