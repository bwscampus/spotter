/**
 * How much smaller an element is drawn than its own sizes say. In a window narrower than a small laptop's the whole
 * board is drawn smaller (prep.css, .pb-fit), and a panel too full for its room smaller again (prep/arrange.ts). An
 * element's own widths and heights leave that out; the pointer and getBoundingClientRect don't.
 */
export const zoomOf = (el: HTMLElement): number => el.currentCSSZoom ?? (parseFloat(el.style.zoom) || 1);
