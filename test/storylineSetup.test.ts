import { describe, expect, it } from "vitest";
import { cleanSetup, setupToSave } from "@/lib/storylines/clean";
import { arrange, change, onAir, onRail } from "@/lib/storylines/setup";
import { storiesOn, type Storyline } from "@/lib/storylines/types";

// The announcer's choices on Create Game (Phase 5, Jed, Dec 4): pins (12 a
// team at most, each team's top 12 until they choose), hide, edit, add, order, and what the
// live screen takes. Made-up storylines.

const row = (key: string, side: Storyline["side"] = "home", extra: Partial<Storyline> = {}): Storyline => ({
  key,
  kind: "leader",
  side,
  playerId: null,
  who: null,
  about: "Falcons",
  headline: `Headline ${key}`,
  support: "",
  source: "Falcons stats",
  ...extra,
});
const ROWS = Array.from({ length: 28 }, (_, i) => row(`k${i}`, i % 2 ? "away" : "home"));
const keys = (rows: Storyline[]) => rows.map((r) => r.key);

const TOP = ROWS.slice(0, 24).map((r) => r.key);
const REST = ["k24", "k25", "k26", "k27"];
/** Five pinned, so there's room to pin more. */
const five = () => TOP.slice(5).reduce((setup, key) => change(ROWS, setup, { kind: "unpin", key }), change(ROWS, null, { kind: "up", key: "k0" }));

describe("arrange", () => {
  it("with no choices, each team's top 12 are pinned in the list's order (Jed, Dec 27)", () => {
    const { pinned, unpinned, hidden } = arrange(ROWS, null);
    expect(keys(pinned)).toEqual(TOP);
    expect(keys(unpinned)).toEqual(REST);
    expect(hidden).toEqual([]);
  });

  it("a new storyline from a later upload follows the announcer's order, not pinned", () => {
    const setup = change(ROWS.slice(0, 6), null, { kind: "unpin", key: "k5" });
    const { pinned, unpinned } = arrange(ROWS, setup);
    expect(keys(pinned)).toEqual(["k0", "k1", "k2", "k3", "k4"]);
    expect(keys(unpinned)).toEqual([...TOP.slice(5), ...REST]);
  });

  it("one team's long list takes none of the other's places, and one about both teams is on the home team's", () => {
    const rows = [...Array.from({ length: 15 }, (_, i) => row(`h${i}`)), row("m", "both"), row("a", "away")];
    expect(keys(arrange(rows, null).pinned)).toEqual([...rows.slice(0, 12).map((r) => r.key), "a"]);
    const { pinned } = arrange([row("m", "both"), ...rows.slice(0, 15), row("a", "away")], null);
    expect(keys(storiesOn(pinned, "home"))).toHaveLength(12);
    expect(keys(storiesOn(pinned, "home"))[0]).toBe("m");
    expect(keys(storiesOn(pinned, "away"))).toEqual(["a"]);
  });

  it("a game whose pins were chosen before keeps them", () => {
    expect(keys(arrange(ROWS, five()).pinned)).toEqual(["k0", "k1", "k2", "k3", "k4"]);
  });
});

describe("change", () => {
  it("pin goes after the last pinned; a team's 13th pin does nothing", () => {
    let setup = change(ROWS, five(), { kind: "pin", key: "k9" });
    expect(keys(arrange(ROWS, setup).pinned)).toEqual(["k0", "k1", "k2", "k3", "k4", "k9"]);
    const full = change(ROWS, null, { kind: "up", key: "k0" });
    expect(arrange(ROWS, full).pinned).toHaveLength(24);
    expect(change(ROWS, full, { kind: "pin", key: "k24" })).toEqual(full);
    // The visitors' board has room again; the home team's doesn't.
    setup = change(ROWS, full, { kind: "unpin", key: "k1" });
    expect(change(ROWS, setup, { kind: "pin", key: "k24" }).pinned).toHaveLength(23);
    expect(change(ROWS, setup, { kind: "pin", key: "k25" }).pinned).toHaveLength(24);
  });

  it("unpin, hide and show again", () => {
    let setup = change(ROWS, null, { kind: "unpin", key: "k1" });
    expect(keys(arrange(ROWS, setup).pinned)).toEqual(TOP.filter((k) => k !== "k1"));
    expect(keys(arrange(ROWS, setup).unpinned)[0]).toBe("k1");
    setup = change(ROWS, setup, { kind: "hide", key: "k0" });
    expect(keys(arrange(ROWS, setup).pinned)).toEqual(TOP.slice(2));
    expect(keys(arrange(ROWS, setup).hidden)).toEqual(["k0"]);
    setup = change(ROWS, setup, { kind: "show", key: "k0" });
    expect(keys(arrange(ROWS, setup).hidden)).toEqual([]);
  });

  it("moves swap on the row's own team's board, and stop at its ends", () => {
    const setup = change(ROWS, null, { kind: "up", key: "k2" });
    expect(keys(arrange(ROWS, setup).pinned)).toEqual(["k2", "k1", "k0", ...TOP.slice(3)]);
    expect(change(ROWS, setup, { kind: "up", key: "k2" }).order).toEqual(setup.order);
    expect(keys(arrange(ROWS, change(ROWS, null, { kind: "down", key: "k23" })).pinned)).toEqual(TOP);
  });

  it("an edit is the announcer's wording, and a both-teams row is then told one way", () => {
    const both = row("m", "both", { sides: { home: { headline: "Home way", support: "" }, away: { headline: "Away way", support: "" } } });
    const setup = change([both], null, { kind: "edit", key: "m", text: { headline: "Rivals since 1962", support: "" } });
    const { pinned } = arrange([both], setup);
    expect(onAir(pinned, "home")[0].headline).toBe("Rivals since 1962");
    expect(onAir(pinned, "away")[0].headline).toBe("Rivals since 1962");
  });

  it("an added storyline is pinned when there's room", () => {
    const mine = row("yours:1", "away", { kind: "yours", source: "Your note" });
    const setup = change(ROWS, five(), { kind: "add", row: mine });
    expect(keys(arrange(ROWS, setup).pinned)).toEqual(["k0", "k1", "k2", "k3", "k4", "yours:1"]);
  });
});

describe("onAir", () => {
  it("each team gets its own and the both-teams ones told its way", () => {
    const both = row("m", "both", {
      sides: { home: { headline: "First of two with the Comets", support: "" }, away: { headline: "First of two with the Falcons", support: "" } },
    });
    const pinned = [row("h", "home", { playerId: "p1" }), both, row("a", "away")];
    expect(onAir(pinned, "home")).toEqual([
      { key: "h", headline: "Headline h", support: "", playerId: "p1" },
      { key: "m", headline: "First of two with the Comets", support: "", playerId: null },
    ]);
    expect(onAir(pinned, "away").map((s) => s.headline)).toEqual(["First of two with the Falcons", "Headline a"]);
  });
});

describe("onRail", () => {
  it("tells every pinned storyline once, in the announcer's order, with whose it is", () => {
    const pinned = [row("h", "home", { playerId: "p1", support: "Since 2021" }), row("m", "both"), row("a", "away")];
    expect(onRail(pinned)).toEqual([
      { key: "h", headline: "Headline h", support: "Since 2021", playerId: "p1", side: "home" },
      { key: "m", headline: "Headline m", support: "", playerId: null, side: "both" },
      { key: "a", headline: "Headline a", support: "", playerId: null, side: "away" },
    ]);
  });
});

describe("cleanSetup", () => {
  const good = { order: ["k0"], pinned: ["k0"], hidden: [], edits: { k0: { headline: "  Pruitt  is 12 from 1,000 ", support: "" } }, added: [] };

  it("an empty object or null is no setup", () => {
    expect(cleanSetup({})).toEqual({ setup: null });
    expect(cleanSetup(null)).toEqual({ setup: null });
  });

  it("tidies a good one", () => {
    expect(cleanSetup(good)?.setup?.edits.k0.headline).toBe("Pruitt is 12 from 1,000");
  });

  it("refuses a 9-word headline, 25 pins, a long support line, or a foreign kind of added row", () => {
    expect(cleanSetup({ ...good, edits: { k0: { headline: "one two three four five six seven eight nine", support: "" } } })).toBeNull();
    expect(cleanSetup({ ...good, pinned: Array.from({ length: 25 }, (_, i) => `k${i}`) })).toBeNull();
    expect(cleanSetup({ ...good, edits: { k0: { headline: "Fine", support: "x".repeat(121) } } })).toBeNull();
    const mine = { key: "yours:1", side: "away", playerId: null, who: null, about: "Comets", headline: "A note", support: "" };
    expect(cleanSetup({ ...good, added: [mine] })?.setup?.added[0]).toMatchObject({ kind: "yours", source: "Your note" });
    expect(cleanSetup({ ...good, added: [{ ...mine, key: "leader:x" }] })).toBeNull();
    expect(cleanSetup({ ...good, added: [{ ...mine, side: "both teams" }] })).toBeNull();
    expect(cleanSetup([])).toBeNull();
  });
});

describe("saving", () => {
  it("refuses a setup the database would, instead of failing to save, and still reads one already saved", () => {
    const mine = Array.from({ length: 40 }, (_, i) =>
      row(`yours:${i}`, "home", { kind: "yours", about: "x".repeat(110), headline: "word ".repeat(7) + "y".repeat(80), support: "z".repeat(90) }),
    );
    const setup = (added: Storyline[]) => ({ order: added.map((r) => r.key), pinned: [], hidden: [], edits: {}, added });
    expect(setupToSave(setup(mine.slice(0, 12)))?.setup?.added).toHaveLength(12);
    const long = mine.map((r) => ({ ...r, key: `${r.key}${"k".repeat(90)}` }));
    expect(setupToSave(setup(long))).toBeNull();
    expect(cleanSetup(setup(long))?.setup?.added).toHaveLength(40);
  });
});
