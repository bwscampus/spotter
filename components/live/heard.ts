// The heard words along the bottom, in whole words (Jed, Dec 30: nothing on the
// board is cut off). The newest stay in view: the oldest give way, a word at a
// time. It measures the line, so it only ever runs after paint, never on the
// voice path.

const widthOf = (el: HTMLElement) => {
  const range = document.createRange();
  range.selectNodeContents(el);
  return range.getBoundingClientRect().width;
};

/** Writes as much of the end of `line` as the element has room for. */
export function writeWords(el: HTMLElement, line: string): void {
  el.textContent = line;
  const room = el.clientWidth;
  let words = line.split(" ");
  // Each pass drops about as much as is over, so it settles in two or three.
  for (let width = widthOf(el); width > room && words.length > 1; width = widthOf(el)) {
    words = words.slice(Math.max(1, Math.floor(words.length * (1 - room / width))));
    el.textContent = words.join(" ");
  }
}
