import type { Placed } from "@/lib/live/prep/sections";
import { playerNumbers, type PlayerNumbers } from "@/lib/live/prep/stats";
import type { LivePlayer } from "@/lib/live/board";

const made = new WeakMap<LivePlayer, Map<string, PlayerNumbers>>();

/** A player's numbers in the section they're in, worked out once: a drag draws the whole team again on every move. */
export function numbersOf({ player, kind }: Placed, sport: string): PlayerNumbers {
  let kinds = made.get(player);
  if (!kinds) made.set(player, (kinds = new Map()));
  const key = `${sport}:${kind}`;
  let numbers = kinds.get(key);
  if (!numbers) kinds.set(key, (numbers = playerNumbers(player, kind, sport)));
  return numbers;
}

/** A storyline as the chip on a player's own box: without the name the box already says. */
export function chipText(headline: string, last: string): string {
  const name = last.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const text = headline.replace(new RegExp(`^${name}(['\u2019]s?)? (is |has |had )?`, "i"), "");
  return text ? text[0].toUpperCase() + text.slice(1) : headline;
}
