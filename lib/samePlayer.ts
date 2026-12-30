import type { Player, StatRow } from "./upload/types";

// Whether two files mean the same person. On its own, so the browser can use it without the upload reader.

/** Lowercase, accents off, punctuation gone, spaces collapsed. */
export function plain(text: string): string {
  return text
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9 ]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/** A last name without a suffix, for matching ("Smith Jr." is "smith"). */
function surname(last: string): string {
  return plain(last).replace(/\s+(jr|sr|ii|iii|iv|v)$/, "");
}

/** "05" on a stats sheet is "5" on the roster. */
const sameNumber = (a: string, b: string): boolean => a === b || (/^\d+$/.test(a) && /^\d+$/.test(b) && Number(a) === Number(b));

/**
 * Whether a stats row is this roster player: the same surname (accents, case
 * and suffixes aside), then the number or the first initial when both sides
 * give one. College stats sheets print every number with two digits, so "05"
 * is "5" unless the first names say otherwise. A row with no surname goes by its
 * number alone; there "0" and "00" stay two players.
 */
export function statRowIsPlayer(row: Pick<StatRow, "number" | "first" | "last">, player: Pick<Player, "number" | "first" | "last">): boolean {
  const last = row.last ? surname(row.last) : "";
  const first = row.first ? plain(row.first) : "";
  if (last !== "" && surname(player.last) === last) {
    if (row.number !== null && player.number !== null && row.number !== player.number)
      return sameNumber(row.number, player.number) && (first === "" || player.first === "" || plain(player.first)[0] === first[0]);
    if (row.number !== null && player.number !== null) return true;
    if (first !== "" && player.first !== "") return plain(player.first)[0] === first[0];
    return true;
  }
  if (last !== "" || row.number === null || player.number === null) return false;
  return row.number === player.number || (Number(row.number) > 0 && sameNumber(row.number, player.number));
}
