// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from "vitest";
import { CLOSE_ALL_EVENT, createBoardWriter } from "@/components/live/boardWriter";

// TECH_RULES rule 1: a tile opens by a DOM flip, never a React render. The
// writer is plain DOM, so it's tested on plain DOM: one open tile per team,
// the newest marked, Esc (closeNewest) closing it, and clicks on the faces.

function tile(key: string, team: string, player = key.split(":")[1]) {
  return `<div data-tile="${key}" data-player="${player}" data-team="${team}">
    <button data-face="rest">rest ${key}</button>
    <article data-face="open" hidden><button data-close>x</button></article>
  </div>`;
}

let root: HTMLElement;
const get = (key: string) => root.querySelector<HTMLElement>(`[data-tile="${key}"]`)!;
const isOpen = (key: string) => {
  const t = get(key);
  return t.hasAttribute("data-open") && !t.querySelector<HTMLElement>("[data-face=open]")!.hidden && t.querySelector<HTMLElement>("[data-face=rest]")!.hidden;
};
const isNewest = (key: string) => get(key).hasAttribute("data-newest");

beforeEach(() => {
  document.body.innerHTML = `<main>${tile("away:a1", "away")}${tile("away:a2", "away")}${tile("home:h1", "home")}${tile("home:h2", "home")}</main>`;
  root = document.querySelector("main")!;
});

describe("createBoardWriter", () => {
  it("opens a tile: the open face shows, the resting one hides, and it's the newest", () => {
    const writer = createBoardWriter(root);
    writer.open("away:a1");
    expect(isOpen("away:a1")).toBe(true);
    expect(isNewest("away:a1")).toBe(true);
    expect(writer.openKeys()).toEqual(["away:a1"]);
  });

  it("keeps one open tile per team: a second from the same team replaces the first", () => {
    const writer = createBoardWriter(root);
    writer.open("away:a1");
    writer.open("home:h1");
    writer.open("away:a2");
    expect(isOpen("away:a1")).toBe(false);
    expect(get("away:a1").querySelector<HTMLElement>("[data-face=rest]")!.hidden).toBe(false);
    expect(writer.openKeys()).toEqual(["home:h1", "away:a2"]);
    expect(isNewest("away:a2")).toBe(true);
    expect(isNewest("home:h1")).toBe(false);
  });

  it("closes the newest on Esc, and the one before it becomes the newest", () => {
    const writer = createBoardWriter(root);
    writer.open("home:h1");
    writer.open("away:a1");
    writer.closeNewest();
    expect(isOpen("away:a1")).toBe(false);
    expect(isNewest("home:h1")).toBe(true);
    writer.closeNewest();
    writer.closeNewest();
    expect(writer.openKeys()).toEqual([]);
  });

  it("opens on a click of the resting face and closes on the ×", () => {
    const writer = createBoardWriter(root);
    get("home:h2").querySelector<HTMLElement>("[data-face=rest]")!.click();
    expect(isOpen("home:h2")).toBe(true);
    get("home:h2").querySelector<HTMLElement>("[data-close]")!.click();
    expect(isOpen("home:h2")).toBe(false);
    writer.destroy();
    get("home:h2").querySelector<HTMLElement>("[data-face=rest]")!.click();
    expect(isOpen("home:h2")).toBe(false);
  });

  it("moves keyboard focus to the × on open and back to the player on close, and leaves it alone otherwise", () => {
    const writer = createBoardWriter(root);
    const rest = get("home:h2").querySelector<HTMLElement>("[data-face=rest]")!;
    const close = get("home:h2").querySelector<HTMLElement>("[data-close]")!;
    rest.focus();
    rest.click();
    expect(document.activeElement).toBe(close);
    close.click();
    expect(document.activeElement).toBe(rest);
    // Opened by the voice step (or another team's click), focus stays where it is.
    writer.open("away:a1");
    expect(document.activeElement).toBe(rest);
  });

  it("opens a player by id, and says when they're not on the board", () => {
    const writer = createBoardWriter(root);
    expect(writer.openPlayer("h1")).toBe(true);
    expect(isOpen("home:h1")).toBe(true);
    expect(writer.openPlayer("nobody")).toBe(false);
  });

  it("closes everything, also when the board asks with its event", () => {
    const writer = createBoardWriter(root);
    writer.open("away:a1");
    writer.open("home:h1");
    get("home:h2").dispatchEvent(new CustomEvent(CLOSE_ALL_EVENT, { bubbles: true }));
    expect(writer.openKeys()).toEqual([]);
    expect(root.querySelectorAll("[data-open]").length).toBe(0);
    writer.open("away:a2");
    writer.closeAll();
    expect(isOpen("away:a2")).toBe(false);
  });

  it("runs the layout's arrange after every change", () => {
    const arrange = vi.fn();
    const writer = createBoardWriter(root, { arrange });
    writer.open("away:a1");
    writer.close("away:a1");
    expect(arrange).toHaveBeenCalledTimes(2);
    expect(arrange).toHaveBeenCalledWith(root);
  });

  it("ignores a key that isn't on the board", () => {
    const writer = createBoardWriter(root);
    writer.open("away:missing");
    writer.close("away:missing");
    expect(writer.openKeys()).toEqual([]);
  });
});
