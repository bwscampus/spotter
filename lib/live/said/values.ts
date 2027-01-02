import type { Mention } from "./mentions";

// =============================================================================
// Does a number that was said mean the number on the board? Normal rounding
// counts (Jed, Jan 1): for 18.4, "18", "about 18" and "18.4" do and 19 doesn't;
// for 18.6, "19" and "almost 19" do; "over 1,200" is 1,243.
// =============================================================================

const value = (text: string) => Number(text.replace(/[,%+]/g, ""));
const places = (text: string) => text.match(/\.(\d+)/)?.[1].length ?? 0;
const round = (n: number, to = 1) => Math.round(Number((n / to).toFixed(6))) * to;

/** How round a number is: 1,200 is said in hundreds, 1,250 in tens, 3,000 in thousands. */
const step = (n: number) => [1000, 100, 10].find((size) => n >= size && n % size === 0) ?? 1;

/** A count or an average: "18" for 18.4, "over 1,200" for 1,243. */
export function meansNumber(said: Mention, board: string): boolean {
  const real = value(board);
  if (!Number.isFinite(real)) return false;
  const n = said.value;
  if (said.digits.length !== String(n).length && !/\./.test(said.digits) && said.digits !== String(n)) return false;
  if (n === 0 && real !== 0) return false;
  const whole = Number.isInteger(n);
  // "18.4", or "18.5" for 18.47.
  if (!whole) {
    const shown = places(said.digits);
    return Number(real.toFixed(shown)) === n || n === real;
  }
  const decimal = places(board) > 0;
  const size = decimal ? 1 : step(n);
  if (said.near === "over" || said.plus) return n === real ? said.plus : n < real && real - n < size && real - n <= real * 0.1 + (decimal ? 1 : 0);
  if (said.near === "under") return real < n && round(real, size) === n && n - real <= n * 0.1;
  if (decimal) return round(real) === n;
  // "about 1,200" for 1,243. Small counts are said exactly.
  if (said.near === "about" && n >= 100) return size > 1 && round(real, size) === n;
  return n === real;
}

const bare = (digits: string) => digits.replace(/^0?\./, "").replace(/\./g, "");

/** A rate with its own way of being said: ".312" as "3 12", "2.10" as "2 10", ".921" as "92 percent". */
export function meansRate(said: Mention, board: string): boolean {
  const real = value(board);
  if (!Number.isFinite(real)) return false;
  const share = /^0?\.\d/.test(board);
  if (said.percent) {
    const percent = share ? Number((real * 100).toFixed(1)) : real;
    return meansNumber(said, Number.isInteger(percent) ? String(percent) : percent.toFixed(1));
  }
  if (said.near) return share ? false : meansNumber(said, board);
  // ".312" as "3 12", and "0.70" as "0 70".
  if (bare(said.digits) === bare(board) || (/^0\./.test(board) && said.digits === `0${bare(board)}`)) return true;
  // "a 2.1 ERA" for 2.10, "6.6 yards a carry" for 6.6, "under 2" isn't said of 1.94 without "under".
  return !share && /\./.test(said.digits) && Number(real.toFixed(places(said.digits))) === said.value;
}

/** "4 and 1", "10 of 12". */
export const meansParts = (said: Mention, board: string): boolean => {
  const parts = board.split(/[-/]/).map(Number);
  return (said.parts?.length ?? 0) === parts.length && parts.every((n, i) => n === said.parts![i]);
};
