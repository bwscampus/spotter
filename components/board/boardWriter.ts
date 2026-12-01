import { countNamed } from "@/lib/board/flip";
import type { Side } from "@/lib/board/types";
import type { CardView } from "@/lib/booth/wire";
import { BOARD_TOAST_MS } from "@/lib/ui/toast";

// =============================================================================
// The live board's hot path: opening and closing boxes.
//
// When a name is heard, the board must change before the next frame. So this
// file never asks React to draw anything, never waits for anything, never
// reads storage or the network, and never measures the page. Every box, every
// open overlay and both football layers were drawn once, hidden, before the
// mic turned on (components/board/GameBoard.tsx). All this does is flip
// `hidden` and set a few data- attributes on elements it found at the start.
//
// test/cardPathIsolation.test.ts holds those rules for the functions here.
// =============================================================================

/** One place a player is drawn: a box, a chip, or his pop-up in the corner stack. */
interface Spot {
  root: HTMLElement;
  rest: HTMLElement | null;
  overlay: HTMLElement;
  kind: "box" | "chip" | "pop";
  /** Which football layer it is on ("H" or "A": who has the ball), or "all". */
  layer: string;
}

export interface WriterSetup {
  /** Who has the ball when the board first shows, or "all" for a sport with one layer. */
  possession: Side | "all";
  /** Each player's surname, to tell when two open boxes share one. */
  lastNames: ReadonlyMap<string, string>;
  /** "#22 CASTELLANO", for the toast when a box is closed. */
  labels: ReadonlyMap<string, string>;
}

const Z_BASE = 40;

export class BoardWriter {
  private readonly spots = new Map<string, Spot[]>();
  private readonly layers = new Map<string, HTMLElement>();
  private readonly stories = new Map<string, HTMLElement[]>();
  private readonly practice = new Map<string, HTMLElement>();
  private readonly practiceCount: HTMLElement | null;
  private readonly practiceDone: HTMLElement | null;
  private readonly practiceGoing: HTMLElement | null;
  private readonly toastBox: HTMLElement | null;
  private readonly toastText: HTMLElement | null;
  private toastTimer: ReturnType<typeof setTimeout> | undefined;
  private lit: Spot[] = [];
  private litStories: HTMLElement[] = [];
  private practiced = 0;
  private streak = 0;
  private possession: Side | "all";
  private open: readonly string[] = [];
  private views: ReadonlyMap<string, CardView> = new Map();
  private readonly setup: WriterSetup;

  /** Finds every element once. Called after the board is drawn, never during a game. */
  constructor(root: HTMLElement, setup: WriterSetup) {
    this.setup = setup;
    this.possession = setup.possession;
    for (const layer of root.querySelectorAll<HTMLElement>("[data-layer]")) this.layers.set(layer.dataset.layer ?? "all", layer);
    for (const element of root.querySelectorAll<HTMLElement>("[data-box]")) {
      const overlay = element.querySelector<HTMLElement>("[data-overlay]");
      const key = element.dataset.key;
      if (!overlay || !key) continue;
      const kind = element.dataset.box === "chip" ? "chip" : element.dataset.box === "pop" ? "pop" : "box";
      const layer = kind === "pop" ? "pop" : (element.closest<HTMLElement>("[data-layer]")?.dataset.layer ?? "all");
      const spot: Spot = { root: element, rest: element.querySelector<HTMLElement>("[data-rest]"), overlay, kind, layer };
      this.spots.set(key, [...(this.spots.get(key) ?? []), spot]);
    }
    for (const row of root.querySelectorAll<HTMLElement>("[data-story]")) {
      const key = row.dataset.story ?? "";
      this.stories.set(key, [...(this.stories.get(key) ?? []), row]);
    }
    for (const item of root.querySelectorAll<HTMLElement>("[data-practice]")) this.practice.set(item.dataset.practice ?? "", item);
    this.practiceCount = root.querySelector<HTMLElement>("[data-practice-count]");
    this.practiceGoing = root.querySelector<HTMLElement>("[data-practice-going]");
    this.practiceDone = root.querySelector<HTMLElement>("[data-practice-done]");
    this.toastBox = root.querySelector<HTMLElement>("[data-toast]");
    this.toastText = root.querySelector<HTMLElement>("[data-toast-text]");
    // A board drawn again keeps the practice names already ticked.
    this.practiced = [...this.practice.values()].filter((item) => item.dataset.done === "true").length;
    this.writePractice();
    this.showLayer();
  }

  /** Who has the ball on screen now. */
  possessionNow(): Side | "all" {
    return this.possession;
  }

  /** The keys open now, newest first. */
  openNow(): readonly string[] {
    return this.open;
  }

  /** How each open box reads now. */
  viewsNow(): ReadonlyMap<string, CardView> {
    return this.views;
  }

  /**
   * HOT PATH. The boxes that should be open, newest first, and how each reads.
   * `named` are the players a voice just named: three in a row that aren't on
   * the units showing flip football's possession (lib/board/flip.ts).
   */
  show(keys: readonly string[], views: ReadonlyMap<string, CardView>, named: readonly string[]): void {
    for (const key of named) {
      const counted = countNamed(this.streak, this.onBoard(key));
      this.streak = counted.streak;
      if (counted.flip) this.turnOver();
      this.tickPractice(key);
    }
    this.open = keys;
    this.views = views;
    this.paint();
  }

  /** HOT PATH. One open box changes which stat line leads. */
  turn(key: string, view: CardView): void {
    for (const spot of this.spots.get(key) ?? []) spot.overlay.dataset.view = view;
  }

  /** Tab, or the Flip possession button: the other team has the ball. Open boxes stay open. */
  flip(): void {
    if (this.possession === "all") return;
    this.streak = 0;
    this.turnOver();
    this.paint();
  }

  /** A tap on a practice name counts like saying it. */
  practise(key: string): void {
    this.tickPractice(key);
  }

  /** Practice starts over: every tick comes off. */
  resetPractice(): void {
    this.practiced = 0;
    for (const item of this.practice.values()) item.dataset.done = "false";
    this.writePractice();
  }

  /** "Closed #22 CASTELLANO. X always closes the newest box." for three seconds, bottom center. */
  toastClosed(key: string): void {
    if (!this.toastBox || !this.toastText) return;
    this.toastText.textContent = `Closed ${this.setup.labels.get(key) ?? "the box"}. X always closes the newest box.`;
    this.toastBox.hidden = false;
    clearTimeout(this.toastTimer);
    this.toastTimer = setTimeout(() => this.clearToast(), BOARD_TOAST_MS);
  }

  /** A new box opening takes the last correction's toast down. */
  clearToast(): void {
    clearTimeout(this.toastTimer);
    if (this.toastBox) this.toastBox.hidden = true;
  }

  /** Stops the toast's timer when the board goes away. */
  stop(): void {
    clearTimeout(this.toastTimer);
  }

  /** True when the player has a box or a chip on the layer showing now. */
  private onBoard(key: string): boolean {
    return (this.spots.get(key) ?? []).some((spot) => spot.layer === this.possession || spot.layer === "all");
  }

  private turnOver(): void {
    this.possession = this.possession === "H" ? "A" : "H";
    this.showLayer();
  }

  private showLayer(): void {
    for (const [name, layer] of this.layers) layer.hidden = name !== "all" && name !== this.possession;
  }

  /** Where an open player is drawn right now: his box if he has one showing, his chip if not, else his pop-up. */
  private spotFor(key: string): Spot | null {
    const all = this.spots.get(key) ?? [];
    const showing = all.filter((spot) => spot.layer === this.possession || spot.layer === "all");
    return showing.find((spot) => spot.kind === "box") ?? showing[0] ?? all.find((spot) => spot.kind === "pop") ?? null;
  }

  private paint(): void {
    for (const spot of this.lit) {
      spot.overlay.hidden = true;
      spot.overlay.dataset.newest = "false";
      spot.root.style.zIndex = "";
      spot.rest?.setAttribute("aria-expanded", "false");
      if (spot.kind === "pop") spot.root.hidden = true;
    }
    for (const row of this.litStories) row.dataset.on = "false";
    this.lit = [];
    this.litStories = [];

    // Two open players with one surname: each shows his first name heavy.
    const surnames = new Map<string, number>();
    for (const key of this.open) {
      const last = this.setup.lastNames.get(key) ?? "";
      surnames.set(last, (surnames.get(last) ?? 0) + 1);
    }

    this.open.forEach((key, index) => {
      const spot = this.spotFor(key);
      if (!spot) return;
      const newest = index === 0;
      spot.overlay.hidden = false;
      spot.overlay.dataset.newest = newest ? "true" : "false";
      spot.overlay.dataset.dupe = (surnames.get(this.setup.lastNames.get(key) ?? "") ?? 0) > 1 ? "true" : "false";
      spot.overlay.dataset.view = this.views.get(key) ?? "facts";
      // The newest sits on top of the older ones.
      spot.root.style.zIndex = String(Z_BASE + (this.open.length - index) * 10);
      spot.rest?.setAttribute("aria-expanded", "true");
      if (spot.kind === "pop") {
        spot.root.hidden = false;
        // Newest at the top of the corner stack.
        spot.root.style.order = String(index);
      }
      this.lit.push(spot);
    });

    // The newest player's storyline lights up in the rail. Nothing new pops up.
    // With no box open nothing is lit: a storyline about the game itself has no player to light it.
    const newest = this.open[0];
    if (newest === undefined) return;
    for (const row of this.stories.get(newest) ?? []) {
      row.dataset.on = "true";
      this.litStories.push(row);
    }
  }

  private tickPractice(key: string): void {
    const item = this.practice.get(key);
    if (!item || item.dataset.done === "true") return;
    item.dataset.done = "true";
    this.practiced += 1;
    this.writePractice();
  }

  private writePractice(): void {
    const shown = Math.min(3, this.practiced);
    if (this.practiceCount) this.practiceCount.textContent = String(shown);
    if (this.practiceGoing) this.practiceGoing.hidden = shown >= 3;
    if (this.practiceDone) this.practiceDone.hidden = shown < 3;
  }
}
