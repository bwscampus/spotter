// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from "vitest";
import { CLOSE_ALL_EVENT, createBoardWriter } from "@/components/live/boardWriter";

// TECH_RULES rule 1: a tile opens by a DOM flip, never a React render. The
// writer is plain DOM, so it's tested on plain DOM: up to three open tiles
// (Jed, Dec 3), the newest marked, the keys closing them, and clicks on the faces.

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
  document.body.innerHTML = `<main>${tile("away:a1", "away")}${tile("away:a2", "away")}${tile("home:h1", "home")}${tile("home:h2", "home")}<div hidden>${tile("other:h1", "home")}${tile("other:o1", "home")}</div></main>`;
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

  it("keeps up to three open, from any team; a fourth closes the oldest", () => {
    const onClose = vi.fn();
    const writer = createBoardWriter(root, { onClose });
    writer.open("away:a1");
    writer.open("away:a2");
    writer.open("home:h1");
    expect(writer.openKeys()).toEqual(["away:a1", "away:a2", "home:h1"]);
    // Numbered in the order they came, for a board that gives a team's newest the most room.
    expect(["away:a1", "away:a2", "home:h1"].map((key) => get(key).dataset.turn)).toEqual(["0", "1", "2"]);
    writer.open("home:h2");
    expect(isOpen("away:a1")).toBe(false);
    expect(get("away:a1").querySelector<HTMLElement>("[data-face=rest]")!.hidden).toBe(false);
    expect(writer.openKeys()).toEqual(["away:a2", "home:h1", "home:h2"]);
    expect(onClose).toHaveBeenCalledWith("a1", "board");
    expect(isNewest("home:h2")).toBe(true);
    expect(root.querySelectorAll("[data-newest]").length).toBe(1);
  });

  it("puts back the one a fourth closed, as the oldest, once there's room, and tells nobody it opened", () => {
    const [onOpen, onShare] = [vi.fn(), vi.fn()];
    const writer = createBoardWriter(root, { onOpen, onShare });
    for (const key of ["away:a1", "away:a2", "home:h1", "home:h2"]) writer.open(key);
    writer.reopen("a1");
    expect(writer.openPlayers()).toEqual(["h2", "h1", "a2"]);
    writer.closePlayer("h2");
    for (const told of [onOpen, onShare]) told.mockClear();
    writer.reopen("a1");
    expect(writer.openPlayers()).toEqual(["h1", "a2", "a1"]);
    expect([isOpen("away:a1"), isNewest("home:h1")]).toEqual([true, true]);
    for (const told of [onOpen, onShare]) expect(told).not.toHaveBeenCalled();
  });

  it("takes a schedule off a player who is called while they're open", () => {
    root.setAttribute("data-live-board", "");
    root.insertAdjacentHTML("beforeend", `<section data-schedule-panel="away"></section>`);
    const panel = root.querySelector<HTMLElement>("[data-schedule-panel]")!;
    const writer = createBoardWriter(root);
    writer.open("away:a1");
    expect(panel.hidden).toBe(false);
    expect(writer.openPlayer("a1")).toBe(true);
    expect(panel.hidden).toBe(true);
  });

  it("moves an open player to another of their places as they were: same turn, same marks, and nobody is told", () => {
    const [onOpen, onClose, onShare] = [vi.fn(), vi.fn(), vi.fn()];
    root.insertAdjacentHTML("beforeend", tile("away:a1-again", "away", "a1"));
    const writer = createBoardWriter(root, { onOpen, onClose, onShare });
    writer.open("away:a1", { scoring: true, from: "Sam" });
    writer.open("home:h1");
    for (const told of [onOpen, onShare]) told.mockClear();
    writer.moveTo("away:a1", "away:a1-again");
    expect([isOpen("away:a1"), isOpen("away:a1-again")]).toEqual([false, true]);
    expect(writer.openKeys()).toEqual(["away:a1-again", "home:h1"]);
    expect(isNewest("home:h1")).toBe(true);
    expect([get("away:a1-again").hasAttribute("data-scoring"), get("away:a1-again").dataset.from]).toEqual([true, "partner"]);
    expect(get("away:a1").dataset.from).toBeUndefined();
    for (const told of [onOpen, onClose, onShare]) expect(told).not.toHaveBeenCalled();
    // Someone who isn't open doesn't move.
    writer.moveTo("away:a2", "home:h2");
    expect(isOpen("home:h2")).toBe(false);
  });

  it("says when a closed tile opens, and how: a tap on it, or a call from the screen", () => {
    const onOpen = vi.fn();
    const writer = createBoardWriter(root, { onOpen });
    get("away:a1").querySelector<HTMLElement>("[data-face=rest]")!.click();
    writer.openPlayer("h1");
    writer.open("away:a2");
    expect(onOpen.mock.calls).toEqual([
      ["a1", "tap"],
      ["h1", "call"],
      ["a2", "call"],
    ]);
    // Already open, by either way in: nothing opened, so nothing is said.
    writer.openPlayer("a1");
    writer.open("home:h1");
    expect(onOpen).toHaveBeenCalledTimes(3);
    // A fourth tile opens and is counted; the one it pushed out isn't opened again.
    writer.open("home:h2");
    expect(onOpen).toHaveBeenLastCalledWith("h2", "call");
    expect(onOpen).toHaveBeenCalledTimes(4);
  });

  it("leaves an open tile as it is when it's opened again: no new newest, no scoring flip", () => {
    const writer = createBoardWriter(root);
    writer.open("away:a1");
    writer.open("home:h1");
    writer.open("away:a1", { scoring: true });
    expect(writer.openKeys()).toEqual(["away:a1", "home:h1"]);
    expect(isNewest("home:h1")).toBe(true);
    expect(get("away:a1").hasAttribute("data-scoring")).toBe(false);
  });

  it("marks a tile a scoring word opened, and clears it on close", () => {
    const writer = createBoardWriter(root);
    writer.openPlayer("h1", { scoring: true });
    expect(get("home:h1").hasAttribute("data-scoring")).toBe(true);
    writer.closePlayer("h1");
    expect(get("home:h1").hasAttribute("data-scoring")).toBe(false);
  });

  it("closes by place from the newest (the 2 and 3 keys), and lists the open players newest first", () => {
    const writer = createBoardWriter(root);
    writer.open("away:a1");
    writer.open("home:h1");
    writer.open("away:a2");
    expect(writer.openPlayers()).toEqual(["a2", "h1", "a1"]);
    expect(writer.closeAt(1)).toBe("h1");
    expect(writer.openPlayers()).toEqual(["a2", "a1"]);
    expect(writer.closeAt(5)).toBeNull();
  });

  it("says how each tile closed: ×, key or board", () => {
    const onClose = vi.fn();
    const writer = createBoardWriter(root, { onClose });
    writer.open("away:a1");
    writer.open("home:h1");
    get("away:a1").querySelector<HTMLElement>("[data-close]")!.click();
    writer.closeNewest();
    expect(onClose.mock.calls).toEqual([
      ["a1", "x"],
      ["h1", "key"],
    ]);
    writer.closePlayer("h1");
    expect(onClose).toHaveBeenCalledTimes(2);
  });

  it("says so for every tile closeAll closes, so the screen forgets who opened with whom", () => {
    const onClose = vi.fn();
    const writer = createBoardWriter(root, { onClose });
    writer.open("away:a1");
    writer.open("home:h1");
    writer.closeAll();
    expect(onClose.mock.calls).toEqual([
      ["a1", "board"],
      ["h1", "board"],
    ]);
  });

  it("never opens a player inside an arrangement the board has hidden (football's other possession)", () => {
    const writer = createBoardWriter(root);
    expect(writer.openPlayer("o1")).toBe(false);
    expect(writer.openPlayer("h1")).toBe(true);
    expect(get("home:h1").hasAttribute("data-open")).toBe(true);
    expect(root.querySelector('[data-tile="other:h1"]')!.hasAttribute("data-open")).toBe(false);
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

  it("marks a tile a booth partner opened, and tells the screen it came from the partner (Jed, Dec 6)", () => {
    get("home:h1").querySelector("article")!.insertAdjacentHTML("beforeend", "<span data-partner-tag>Opened by your partner</span>");
    const onOpen = vi.fn();
    const onShare = vi.fn();
    const writer = createBoardWriter(root, { onOpen, onShare });
    expect(writer.openPlayer("h1", { from: "Sam" })).toBe(true);
    expect(get("home:h1").getAttribute("data-from")).toBe("partner");
    expect(get("home:h1").querySelector("[data-partner-tag]")!.textContent).toBe("Opened by Sam");
    expect(onOpen).toHaveBeenCalledWith("h1", "partner");
    expect(onShare).toHaveBeenCalledWith("h1", "partner");
    // Closed here, it loses the mark; opened by this laptop next time, it has none.
    writer.close("home:h1");
    expect(get("home:h1").hasAttribute("data-from")).toBe(false);
    writer.openPlayer("h1");
    expect(get("home:h1").hasAttribute("data-from")).toBe(false);
    expect(onShare).toHaveBeenLastCalledWith("h1", "call");
  });

  it("tells onShare about every open after onOpen, a tap included, and never about one already open", () => {
    const calls: string[] = [];
    const writer = createBoardWriter(root, { onOpen: (id, how) => calls.push(`open ${id} ${how}`), onShare: (id, how) => calls.push(`share ${id} ${how}`) });
    get("away:a1").querySelector<HTMLElement>("[data-face=rest]")!.click();
    writer.openPlayer("a1");
    writer.openPlayer("a2");
    expect(calls).toEqual(["open a1 tap", "share a1 tap", "open a2 call", "share a2 call"]);
  });

  it("ignores a key that isn't on the board", () => {
    const writer = createBoardWriter(root);
    writer.open("away:missing");
    writer.close("away:missing");
    expect(writer.openKeys()).toEqual([]);
  });
});
