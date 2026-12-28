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

/** How much room a surname takes, in average letters: W and M are wider, so "Newman" needs more than "Vernon". */
export function nameRoom(last: string): number {
  const wide = (letter: RegExp) => last.match(letter)?.length ?? 0;
  return Math.max(5, last.length + 0.4 * wide(/w/gi) + 0.1 * wide(/m/gi));
}

/** Who a player with no numbers is, a line each: what they play, their size, where they're from, and the first note on them. */
export function bioOf({ player, position }: Placed): string[] {
  const line = (...parts: (string | null | undefined)[]) => parts.filter(Boolean).join(" · ");
  return [line(position, player.grade), line(player.height, player.weight), line(player.hometown), line(player.facts[0])].filter(Boolean);
}

/** The one number a player shrunk to a name still has room for: "8.1 PPG". */
export function oneNumber(numbers: PlayerNumbers): string {
  const cell = numbers.rest.find((c) => c && number(c.value));
  return cell ? `${cell.value} ${cell.label}` : "";
}
const number = (value: string) => Number(value.replace(/[^\d.]/g, "")) || 0;

/** A storyline as the chip on a player's own box: without the name the box already says. */
export function chipText(headline: string, last: string): string {
  const name = last.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const text = headline.replace(new RegExp(`^${name}(['\u2019]s?)? (is |has |had )?`, "i"), "");
  return text ? text[0].toUpperCase() + text.slice(1) : headline;
}
