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
//   two line-ups are as long, an opening either of them pairs is right.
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

/** Pairs (mention index, opening index) of the longest common sequence, and the openings that some line-up as long pairs with a mention. */
function lineUp(mentions: readonly string[], openings: readonly string[]): { pairs: Array<[number, number]>; fits: ReadonlySet<number> } {
  const m = mentions.length;
  const n = openings.length;
  const table = () => Array.from({ length: m + 1 }, () => new Array<number>(n + 1).fill(0));
  // The longest from here on, and the longest up to here.
  const best = table();
  for (let i = m - 1; i >= 0; i--) {
    for (let j = n - 1; j >= 0; j--) {
      best[i][j] = mentions[i] === openings[j] ? best[i + 1][j + 1] + 1 : Math.max(best[i + 1][j], best[i][j + 1]);
    }
  }
  const upTo = table();
  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      upTo[i][j] = mentions[i - 1] === openings[j - 1] ? upTo[i - 1][j - 1] + 1 : Math.max(upTo[i - 1][j], upTo[i][j - 1]);
    }
  }
  const fits = new Set<number>();
  for (let i = 0; i < m; i++) {
    for (let j = 0; j < n; j++) if (mentions[i] === openings[j] && upTo[i][j] + 1 + best[i + 1][j + 1] === best[0][0]) fits.add(j);
  }
  const pairs: Array<[number, number]> = [];
  let i = 0;
  let j = 0;
  while (i < m && j < n) {
    if (mentions[i] === openings[j]) {
      pairs.push([i, j]);
      i++;
      j++;
    } else if (best[i + 1][j] >= best[i][j + 1]) i++;
    else j++;
  }
  return { pairs, fits };
}

export function scoreCall(mentions: readonly string[], events: readonly BoardEvent[]): CallScore {
  // Each opening, with where it sits among all the events.
  const openings = events.flatMap((event, at) => (event.kind === "open" ? [{ player: event.player, at }] : []));
  const { pairs, fits } = lineUp(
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
    if (mentionOf.has(j) || fits.has(j)) return;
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
