import { describe, expect, it } from "vitest";
import { remapIds, type KeyedPlayer } from "@/lib/cards/playerKey";
import { buildSnapshot, type LoadedGame } from "@/lib/game/buildGame";
import { isSnapshot, parseSnapshot } from "@/lib/game/snapshot";

// =============================================================================
// Out tonight: the list belongs to the game and follows a refresh. Nothing
// sets it since live stats went (Nov 29), but the snapshot keeps reading it.
// Made-up names only.
// =============================================================================

const ROSTER: KeyedPlayer[] = [
  { playerId: "H7-CASTELLANE", side: "home", jersey: "7", first: "Ivo", last: "Castellane", position: "QB", season: { pass_att: 90 } },
  { playerId: "H14-ORMSBY", side: "home", jersey: "14", first: "Gil", last: "Ormsby", position: "QB", season: { pass_att: 3 } },
  { playerId: "H22-FENNIMORE", side: "home", jersey: "22", first: "Reed", last: "Fennimore", position: "RB" },
  { playerId: "H81-PREWITT", side: "home", jersey: "81", first: "Dax", last: "Prewitt", position: "WR" },
  { playerId: "A17-QUILLON", side: "away", jersey: "17", first: "Marek", last: "Quillon", position: "LB" },
  { playerId: "A12-VANTREE", side: "away", jersey: "12", first: "Cole", last: "Vantree", position: "QB" },
];

describe("the list belongs to the game", () => {
  const loaded = {
    home: { id: "h", school: "Northfield", mascot: "Bears", sport: "football", playerCount: 4, statsAsOf: null, primary_color: null },
    away: { id: "a", school: "Southpoint", mascot: "Hawks", sport: "football", playerCount: 2, statsAsOf: null, primary_color: null },
    sport: "football",
    watchlist: { entries: [{ name: "Fennimore", aliases: [], players: [] }], keyterms: [] },
    keyterm: { kind: "ok", keyterms: [] },
    teamSounds: [],
    lookAlikeDrops: [],
    benchExactOnly: [],
    firstNameCollisions: [],
    statsRoster: ROSTER,
  } as unknown as LoadedGame;
  const choices = { wearing: { home: "", away: "" }, keytermBoost: false, gameId: "g1", recorded: true, statsEnabled: true, statsAuto: true };

  it("is on the snapshot, only ids on tonight's roster, and survives a round trip", () => {
    const snapshot = buildSnapshot(loaded, { ...choices, out: ["H22-FENNIMORE", "NOBODY"] });
    expect(snapshot.out).toEqual(["H22-FENNIMORE"]);
    expect(parseSnapshot(JSON.stringify(snapshot))?.out).toEqual(["H22-FENNIMORE"]);
    expect(buildSnapshot(loaded, choices).out).toBeUndefined();
    expect(isSnapshot({ ...snapshot, out: "H22-FENNIMORE" })).toBe(false);
    expect(isSnapshot({ ...snapshot, out: undefined })).toBe(true);
  });

  it("follows a refresh that fixes a name or a number, and drops an id nobody has", () => {
    const fixed: KeyedPlayer[] = [
      { ...ROSTER[2], playerId: "H22-FENIMORE", last: "Fenimore" },
      { ...ROSTER[3], playerId: "H18-PREWITT", jersey: "18" },
      ROSTER[4],
    ];
    expect(remapIds(["H22-FENNIMORE", "H81-PREWITT", "A17-QUILLON", "H7-CASTELLANE"], fixed, [ROSTER])).toEqual(["H22-FENIMORE", "H18-PREWITT", "A17-QUILLON"]);
  });
});
