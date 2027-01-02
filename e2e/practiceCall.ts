// =============================================================================
// Scoring a practice call (Phase 5, Jed, Dec 3): which names the board caught
// and which tiles it opened wrongly, from the order things happened in. No
// timing: the recordings are played in real time, and a board event can't be
// tied to a moment in the audio, so the script's names and the board's
// openings are lined up as two sequences (the longest common one).
//
// - A mention is caught when its player's tile opened for it, or was already
//   open when it was said.
// - An opening is wrong when its player wasn't said at that point: not the
//   name it lines up with, and not any name said between the mentions around
//   it. A brief one (shown by an interim result, then taken back) counts. When
//   several line-ups are as long, the one with the fewest wrong counts.
//
// Pure, so test/practiceCall.test.ts checks it without a browser.
// =============================================================================

export interface RosterName {
  first: string;
  last: string;
}

/** "Isaiah Carter": the key a mention and a tile share. */
export const nameKey = (p: RosterName) => `${p.first} ${p.last}`;

/**
 * Every roster name the script says, in order. A last name two players share
 * is told apart by the first name said before it (the practice script always
 * says it). Pauses like [[slnc 600]] are dropped.
 */
export function mentionsIn(script: string, roster: readonly RosterName[]): string[] {
  const words = script
    .replace(/\[\[[^\]]*\]\]/g, " ")
    .toLowerCase()
    .split(/[^a-z']+/)
    .map((word) => word.replace(/'s$/, "").replace(/'/g, ""))
    .filter(Boolean);
  const byLast = new Map<string, RosterName[]>();
  for (const p of roster) byLast.set(p.last.toLowerCase(), [...(byLast.get(p.last.toLowerCase()) ?? []), p]);
  const mentions: string[] = [];
  words.forEach((word, i) => {
    const players = byLast.get(word);
    if (!players) return;
    const named = players.length === 1 ? players[0] : players.find((p) => p.first.toLowerCase() === words[i - 1]);
    if (!named) throw new Error(`"${word}" is said without a first name, and ${players.length} players share it`);
    mentions.push(nameKey(named));
  });
  return mentions;
}

/** A tile opening or closing, in the order the board did it. */
export interface BoardEvent {
  kind: "open" | "close";
  /** The player's name key. */
  player: string;
}

export interface CallScore {
  total: number;
  caught: number;
  /** Mentions the board missed, in order. */
  missed: string[];
  /** Openings of a player who wasn't said at that point. */
  wrong: string[];
}

/**
 * Pairs (mention index, opening index) of the longest common sequence. When
 * several are as long, the one that leaves the fewest openings wrong: an
 * opening outside the pairs is wrong unless its player was said between the
 * mentions around it. One line-up judges every opening.
 */
function lineUp(mentions: readonly string[], openings: readonly string[]): Array<[number, number]> {
  const same: Array<[number, number]> = [];
  mentions.forEach((player, i) => openings.forEach((opened, j) => opened === player && same.push([i, j])));
  /** Openings after pair `a` and before pair `b` that nobody's name between them explains. */
  const wrongBetween = (a: readonly [number, number] | null, b: readonly [number, number] | null) => {
    const said = new Set(mentions.slice(a ? a[0] : 0, b ? b[0] + 1 : mentions.length));
    return openings.slice(a ? a[1] + 1 : 0, b ? b[1] : openings.length).filter((player) => !said.has(player)).length;
  };
  // The best line-up that starts at each pair, from the last pair back.
  const rest: Array<{ length: number; wrong: number; next: number }> = [];
  const bestAfter = (at: readonly [number, number] | null, from: number) => {
    let best = { length: 0, wrong: wrongBetween(at, null), next: -1 };
    for (let k = from; k < same.length; k++) {
      if (at && (same[k][0] <= at[0] || same[k][1] <= at[1])) continue;
      if (rest[k].length < best.length) continue;
      const wrong = rest[k].wrong + wrongBetween(at, same[k]);
      if (rest[k].length > best.length || wrong < best.wrong) best = { length: rest[k].length, wrong, next: k };
    }
    return best;
  };
  for (let k = same.length - 1; k >= 0; k--) {
    const after = bestAfter(same[k], k + 1);
    rest[k] = { ...after, length: after.length + 1 };
  }
  const pairs: Array<[number, number]> = [];
  for (let k = bestAfter(null, 0).next; k >= 0; k = rest[k].next) pairs.push(same[k]);
  return pairs;
}

export function scoreCall(mentions: readonly string[], events: readonly BoardEvent[]): CallScore {
  // Each opening, with where it sits among all the events.
  const openings = events.flatMap((event, at) => (event.kind === "open" ? [{ player: event.player, at }] : []));
  const pairs = lineUp(
    mentions,
    openings.map((o) => o.player),
  );
  const openingOf = new Map(pairs.map(([mention, opening]) => [mention, opening]));
  const mentionOf = new Map(pairs.map(([mention, opening]) => [opening, mention]));

  /** Who is open after the first `count` events. */
  const openAfter = (count: number) => {
    const open = new Set<string>();
    for (const event of events.slice(0, count)) {
      if (event.kind === "open") open.add(event.player);
      else open.delete(event.player);
    }
    return open;
  };

  // A mention with no opening is still caught if its tile was open at some point between the openings around it.
  const missed: string[] = [];
  mentions.forEach((player, i) => {
    if (openingOf.has(i)) return;
    let before = 0;
    for (let k = i - 1; k >= 0; k--) {
      if (openingOf.has(k)) {
        before = openings[openingOf.get(k)!].at + 1;
        break;
      }
    }
    let after = events.length;
    for (let k = i + 1; k < mentions.length; k++) {
      if (openingOf.has(k)) {
        after = openings[openingOf.get(k)!].at;
        break;
      }
    }
    // Up to and including the next matched opening: one tile can answer the same name said twice in a row ("…Xavier Blankenship. Blankenship and Radovanovic in the circle").
    let open = false;
    for (let at = before; at <= Math.min(after + 1, events.length) && !open; at++) open = openAfter(at).has(player);
    if (!open) missed.push(player);
  });

  // An opening with no mention is wrong unless its player was said between the mentions around it (a tile shown twice for one name).
  const wrong: string[] = [];
  openings.forEach((opening, j) => {
    if (mentionOf.has(j)) return;
    let from = 0;
    for (let k = j - 1; k >= 0; k--) {
      if (mentionOf.has(k)) {
        from = mentionOf.get(k)!;
        break;
      }
    }
    let to = mentions.length - 1;
    for (let k = j + 1; k < openings.length; k++) {
      if (mentionOf.has(k)) {
        to = mentionOf.get(k)!;
        break;
      }
    }
    if (!mentions.slice(from, to + 1).includes(opening.player)) wrong.push(opening.player);
  });

  return { total: mentions.length, caught: mentions.length - missed.length, missed, wrong };
}
