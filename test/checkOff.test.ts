// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from "vitest";
import { attachCheckOff, checkKey } from "@/components/live/checkOff";
import { readChecked, writeChecked } from "@/lib/live/checkedStore";

// Jed, Dec 8: click a storyline, or a fact or stat on an open tile, to turn it
// gray; click again to bring it back. Plain DOM, like the board writer.

let root: HTMLElement;
const get = (id: string) => root.querySelector<HTMLElement>(`#${id}`)!;

beforeEach(() => {
  localStorage.clear();
  document.body.innerHTML = `<div data-live-board>
    <ul data-stories><li id="story" data-story data-check="story">Hargrove leads the league</li></ul>
    <div data-tile="away:p1" data-player="p1">
      <button data-face="rest"><dl><div id="rest-ppg" data-check="stat"><dd>10.3</dd><dt>PPG</dt></div></dl></button>
      <article data-face="open">
        <dl><div id="ppg" data-check="stat"><dd>10.3</dd><dt>PPG</dt></div></dl>
        <ul><li id="fact" data-check="fact">* Three-year starter</li></ul>
      </article>
    </div>
    <div data-tile="home:p2" data-player="p2"><article data-face="open"><dl><div id="ppg2" data-check="stat"><dd>9.0</dd><dt>PPG</dt></div></dl></article></div>
  </div>`;
  root = document.querySelector("[data-live-board]")!;
});

describe("checking things off", () => {
  it("a click turns a storyline, a fact or a stat gray, and a second click brings it back", () => {
    const checks = attachCheckOff(root);
    for (const id of ["story", "fact", "ppg"]) {
      get(id).click();
      expect(get(id).hasAttribute("data-done"), id).toBe(true);
      get(id).click();
      expect(get(id).hasAttribute("data-done"), id).toBe(false);
    }
    checks.destroy();
  });

  it("a stat is checked for its own player only, and a resting tile's stat line isn't checkable", () => {
    attachCheckOff(root);
    get("ppg").click();
    expect(get("ppg2").hasAttribute("data-done")).toBe(false);
    get("rest-ppg").click();
    expect(get("rest-ppg").hasAttribute("data-done")).toBe(false);
  });

  it("keys hold the kind, the player and the words, never the asterisk", () => {
    expect(checkKey(get("fact"))).toBe("fact|p1|Three-year starter");
    expect(checkKey(get("ppg"))).toBe("stat|p1|PPG");
    expect(checkKey(get("story"))).toBe("story||Hargrove leads the league");
  });

  it("the same words twice in one tile are two items, and a redrawn item is marked again", async () => {
    root
      .querySelector("[data-tile='away:p1'] article")!
      .insertAdjacentHTML("beforeend", `<dl><div id="ppg-career" data-check="stat"><dd>11.0</dd><dt>PPG</dt></div></dl>`);
    const checks = attachCheckOff(root);
    get("ppg-career").click();
    expect(get("ppg-career").hasAttribute("data-done")).toBe(true);
    expect(get("ppg").hasAttribute("data-done")).toBe(false);
    expect(checkKey(get("ppg-career"))).toBe("stat|p1|PPG#1");
    get("story").click();
    const list = root.querySelector("[data-stories]")!;
    list.innerHTML = `<li id="story" data-story data-check="story">Hargrove leads the league</li>`;
    await Promise.resolve();
    expect(get("story").hasAttribute("data-done")).toBe(true);
    checks.destroy();
  });

  it("tells the screen what is checked after each click, and set() brings a saved list back after the board is drawn again", () => {
    const heard = vi.fn();
    const checks = attachCheckOff(root, heard);
    get("fact").click();
    get("story").click();
    expect(heard).toHaveBeenLastCalledWith(["fact|p1|Three-year starter", "story||Hargrove leads the league"]);
    const saved = checks.keys();
    checks.destroy();
    get("fact").removeAttribute("data-done");
    get("story").removeAttribute("data-done");
    const again = attachCheckOff(root);
    again.set(saved);
    expect(get("fact").hasAttribute("data-done")).toBe(true);
    expect(get("story").hasAttribute("data-done")).toBe(true);
    again.set([]);
    expect(root.querySelector("[data-done]")).toBeNull();
  });
});

describe("what is kept for a game", () => {
  it("is read back per game, and an empty list forgets the game", () => {
    writeChecked("g1", ["story||A"]);
    writeChecked("g2", ["fact|p1|B"]);
    expect(readChecked("g1")).toEqual(["story||A"]);
    expect(readChecked("g2")).toEqual(["fact|p1|B"]);
    writeChecked("g1", []);
    expect(readChecked("g1")).toEqual([]);
  });

  it("keeps the last three games", () => {
    for (const [i, id] of ["a", "b", "c", "d"].entries()) writeChecked(id, ["story||x"], 1000 + i);
    expect(readChecked("a")).toEqual([]);
    expect(readChecked("d")).toEqual(["story||x"]);
  });

  it("survives a full or blocked store", () => {
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("full");
    });
    expect(() => writeChecked("g1", ["story||A"])).not.toThrow();
    vi.restoreAllMocks();
  });
});
