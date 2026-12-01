import type { GameSnapshot } from "@/lib/game/snapshot";
import { cardsFor, type WatchlistPlayer } from "@/lib/watchlist";
import { boardKey, toBoardPlayer } from "./boardPlayer";
import type { BoardPlayer, BoardTeam, Side } from "./types";

// =============================================================================
// A game snapshot, read as the board needs it: its players, its two teams,
// and the link between a box and the speech engine's own player objects.
// Run when the game opens or its rosters are refreshed, never per result.
// =============================================================================

/** Every player on the board. A game saved before the board existed has only the players it listens for. */
export function boardPlayersOf(game: Pick<GameSnapshot, "board" | "watchlist">): BoardPlayer[] {
  if (game.board && game.board.length > 0) return game.board;
  const seen = new Set<string>();
  const players: BoardPlayer[] = [];
  for (const entry of game.watchlist) {
    for (const card of cardsFor(entry)) {
      const player = toBoardPlayer(card, true);
      if (seen.has(player.key)) continue;
      seen.add(player.key);
      players.push(player);
    }
  }
  return players;
}

export function boardTeams(game: Pick<GameSnapshot, "home" | "away">): Record<Side, BoardTeam> {
  return {
    H: { side: "H", name: game.home.name, color: game.home.color ?? null },
    A: { side: "A", name: game.away.name, color: game.away.color ?? null },
  };
}

/**
 * The speech engine names a player by its own object, and the board by a key.
 * This is both directions, built once per game:
 *
 *   keyOf      engine player -> board key, read when a box opens by voice.
 *   playerOf   board key -> a player object, read when a box is tapped.
 *
 * A player with spotting off is not in the watchlist at all, so he gets a
 * stand-in object here: enough for his box to open by tap and close with X.
 */
export interface PlayerLinks {
  keyOf: Map<WatchlistPlayer, string>;
  playerOf: Map<string, WatchlistPlayer>;
}

export function linkPlayers(game: Pick<GameSnapshot, "watchlist">, board: readonly BoardPlayer[]): PlayerLinks {
  const keyOf = new Map<WatchlistPlayer, string>();
  const playerOf = new Map<string, WatchlistPlayer>();
  for (const entry of game.watchlist) {
    for (const player of entry.players ?? []) {
      const key = boardKey(player);
      keyOf.set(player, key);
      if (!playerOf.has(key)) playerOf.set(key, player);
    }
  }
  for (const player of board) {
    if (playerOf.has(player.key)) continue;
    const standIn: WatchlistPlayer = {
      jersey: player.no,
      first_name: player.first,
      last_name: player.last,
      position: player.pos,
      grade: null,
      height: null,
      weight: null,
      side: player.side,
      stat_lines: [],
    };
    keyOf.set(standIn, player.key);
    playerOf.set(player.key, standIn);
  }
  return { keyOf, playerOf };
}
