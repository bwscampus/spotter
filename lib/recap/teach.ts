import { onlyGameWords } from "@/lib/live/gameWords";
import { compileWatchlist, phoneticKeys, scoreAgainst } from "@/lib/matching/matcher";
import { buildGameWatchlist, type GamePlayer } from "@/lib/rosters/buildWatchlist";
import { toSpokenForm } from "@/lib/rosters/spokenForms";
import type { SpotMode } from "@/lib/rosters/types";
import { SOUNDS_ALIKE_RATIO } from "@/lib/sameNames";

// =============================================================================
// "Teach it as Okafor" (Post-Game Screen; Jed, Dec 5): a spelling the mic
// wrote becomes one more way to hear a player, an exact one, on every later
// game (roster_players.heard_as). So it's only offered, and only saved, when
// it's safe: not a word every call says, not a few letters, and not something
// that sounds like another player in the game. The page asks before it offers
// and the server asks again before it saves; both ask here.
//
// The matcher is used as it is (TECH_RULES rule 9): the same scoring, the same
// "sounds alike" ratio Create Game uses for similar names.
// =============================================================================

/** roster_players.heard_as: at most 8 forms, each 40 characters or fewer (save_roster, 0012). */
export const MAX_HEARD_AS = 8;
export const MAX_HEARD_CHARS = 40;
/** Shorter than this is a syllable, and fires on everything. */
export const MIN_HEARD_LETTERS = 4;

export interface TeachPlayer {
  /** roster_players.id */
  id: string;
  last: string;
  /** Every way the name is heard already (lib/rosters/spokenForms.ts). */
  forms: string[];
  spotMode: SpotMode;
  /** How many spellings the player has been taught. */
  taught: number;
}

export type TeachRefusal = "short" | "long" | "game_word" | "gone" | "known" | "full" | "sounds_like";

/** The spelling as it's saved: trimmed, lower case, single spaces. */
export function heardForm(heard: string): string {
  return heard.replace(/\s+/g, " ").trim().toLowerCase();
}

/** Why this spelling can't be taught to this player, or null when it can. `home` and `away` are the game's two teams. */
export function canTeach(heard: string, playerId: string, home: readonly TeachPlayer[], away: readonly TeachPlayer[]): TeachRefusal | null {
  const written = heardForm(heard);
  if (written.length > MAX_HEARD_CHARS) return "long";
  const form = toSpokenForm(written);
  if (form.length < MIN_HEARD_LETTERS) return "short";
  if (onlyGameWords(written)) return "game_word";

  const target = [...home, ...away].find((player) => player.id === playerId);
  if (!target || target.spotMode === "off") return "gone";
  if (target.forms.includes(form)) return "known";
  if (target.taught >= MAX_HEARD_AS) return "full";

  const asGame = (player: TeachPlayer): GamePlayer => ({
    jersey: null,
    last_name: player.last,
    spoken_forms: player.forms,
    spot_mode: player.spotMode,
    rosterId: player.id,
  });
  const { entries } = buildGameWatchlist(home.map(asGame), away.map(asGame));
  const compiled = compileWatchlist(entries);
  const keys = phoneticKeys(form);
  for (let i = 0; i < entries.length; i++) {
    // Whoever shares the player's last name is taught with them: one name, one sound.
    if ((entries[i].players ?? []).some((player) => player.rosterId === playerId)) continue;
    const { score, minScore } = scoreAgainst(form, keys, compiled[i]);
    if (score >= minScore * SOUNDS_ALIKE_RATIO) return "sounds_like";
  }
  return null;
}
