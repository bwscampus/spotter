// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from "vitest";
import { attachCheckOff, itemKey } from "@/components/live/checkOff";
import { createGrays } from "@/lib/live/said/grays";
import { shortId } from "@/lib/live/said/items";

// Jed, Dec 8: click a storyline, or a fact or stat on an open tile, to turn it
// gray; click again to bring it back. Jan 1: voice uses the same list, and the
// side boards' team stats and leaders are clicked the same way.

let root: HTMLElement;
const get = (id: string) => root.querySelector<HTMLElement>(`#${id}`)!;
const gray = (id: string) => get(id).hasAttribute("data-done");
const attach = (more: Partial<Parameters<typeof attachCheckOff>[1]> = {}) => attachCheckOff(root, { sport: "basketball", grays: createGrays(), ...more });

beforeEach(() => {
  document.body.innerHTML = `<div data-live-board>
    <dl><div id="lead" data-check="team" data-item="stat|p1|season|pts|avg"><dt>Points</dt><dd>Hargrove 10.3</dd></div>
      <div id="league" data-check="team" data-item="team|home|league"><dd>5-1</dd><dt>League</dt></div></dl>
    <ul data-stories><li id="story" data-story data-story-key="s1" data-check="story">Hargrove leads the league</li></ul>
    <div data-tile="away:p1" data-player="p1">
      <button data-face="rest"><dl><div id="rest-ppg" data-check="stat"><dd>10.3</dd><dt>PPG</dt></div></dl></button>
      <article data-face="open">
        <dl><div id="ppg" data-check="stat"><dd>10.3</dd><dt>PPG</dt></div></dl>
        <ul><li id="fact" data-check="fact">* Three-year starter</li></ul>
        <table><thead><tr><td></td><th scope="col">PTS</th><th scope="col">REB</th></tr></thead>
          <tbody><tr><th scope="row">Last 5</th><td id="l5" data-check="stat">12.0</td><td>4.0</td></tr></tbody></table>
      </article>
    </div>
    <div data-tile="home:p2" data-player="p2"><article data-face="open"><dl><div id="ppg2" data-check="stat"><dd>9.0</dd><dt>PPG</dt></div></dl></article></div>
  </div>`;
  root = document.querySelector("[data-live-board]")!;
});

describe("checking things off", () => {
  it("a click turns a storyline, a fact, a stat or a team stat gray, and a second click brings it back", () => {
    const checks = attach();
    for (const id of ["story", "fact", "ppg", "league", "l5"]) {
      get(id).click();
      expect(gray(id), id).toBe(true);
      get(id).click();
      expect(gray(id), id).toBe(false);
    }
    checks.destroy();
  });

  it("a stat is checked for its own player only, and a resting tile's stat line isn't checkable", () => {
    attach();
    get("ppg").click();
    expect(gray("ppg2")).toBe(false);
    get("rest-ppg").click();
    expect(gray("rest-ppg")).toBe(false);
    expect(gray("ppg")).toBe(true);
  });

  it("names each item the way both laptops and the voice do", () => {
    expect(itemKey(get("fact"), "basketball")).toBe("fact|p1|three-year starter");
    expect(itemKey(get("ppg"), "basketball")).toBe("stat|p1|season|pts|avg");
    expect(itemKey(get("l5"), "basketball")).toBe("stat|p1|last5|pts|avg");
    expect(itemKey(get("story"), "basketball")).toBe("story|s1");
    expect(itemKey(get("league"), "basketball")).toBe("team|home|league");
  });

  it("a leader on the side board and the same stat on that player's tile are one item", () => {
    attach();
    get("lead").click();
    expect(gray("ppg")).toBe(true);
    get("ppg").click();
    expect(gray("lead")).toBe(false);
  });

  it("the same stat twice in one tile is two items to a click, and a redrawn item is marked again", async () => {
    root
      .querySelector("[data-tile='away:p1'] article")!
      .insertAdjacentHTML("beforeend", `<dl><div id="ppg-career" data-check="stat"><dd>11.0</dd><dt>PPG</dt></div></dl>`);
    const checks = attach();
    get("ppg-career").click();
    expect(gray("ppg-career")).toBe(true);
    expect(gray("ppg")).toBe(false);
    get("story").click();
    const list = root.querySelector("[data-stories]")!;
    list.innerHTML = `<li id="story" data-story data-story-key="s1" data-check="story">Hargrove leads the league</li>`;
    await Promise.resolve();
    expect(gray("story")).toBe(true);
    // New words in the same place are another item.
    get("fact").click();
    get("fact").firstChild!.nodeValue = "Four-year starter";
    await Promise.resolve();
    expect(gray("fact")).toBe(false);
    checks.destroy();
  });

  it("tells the screen what was clicked and whether it's gray now", () => {
    const heard = vi.fn();
    attach({ onClick: heard });
    get("fact").click();
    get("fact").click();
    expect(heard.mock.calls).toEqual([
      ["fact|p1|three-year starter", true],
      ["fact|p1|three-year starter", false],
    ]);
  });

  it("grays what was said without a click, and a click brings that back: one list", () => {
    const grays = createGrays();
    const checks = attach({ grays });
    grays.said([shortId("stat|p1|season|pts|avg"), "zzzzzzzzzzz"], { on: true, now: 0 });
    checks.paint();
    expect([gray("ppg"), gray("lead"), gray("rest-ppg"), gray("ppg2")]).toEqual([true, true, false, false]);
    get("ppg").click();
    expect([gray("ppg"), gray("lead")]).toEqual([false, false]);
    expect(grays.ids()).toEqual(["zzzzzzzzzzz"]);
  });

  it("a board drawn again shows what was gray", () => {
    const grays = createGrays();
    attach({ grays }).destroy();
    grays.click(shortId("story|s1"), 0);
    attach({ grays });
    expect(gray("story")).toBe(true);
  });

  it("lists what the board shows for the voice, never a resting tile's or one with no name", () => {
    get("fact").insertAdjacentHTML("afterend", `<li id="coach" data-check="fact"></li>`);
    root.insertAdjacentHTML("beforeend", `<p data-check="fact">Coach Dan Prewitt</p>`);
    expect(attach().items()).toEqual([
      { key: "stat|p1|season|pts|avg", value: "Hargrove 10.3" },
      { key: "team|home|league", value: "5-1" },
      { key: "stat|p1|season|pts|avg", value: "10.3" },
      { key: "fact|p1|three-year starter", value: "Three-year starter" },
      { key: "stat|p1|last5|pts|avg", value: "12.0" },
      { key: "stat|p2|season|pts|avg", value: "9.0" },
    ]);
  });
});
