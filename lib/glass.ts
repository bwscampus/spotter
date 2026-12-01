// Where real liquid glass (liquid-glass-react) can be drawn. It is an SVG
// displacement filter behind backdrop-filter, which only Chromium browsers
// (Chrome, Edge) render; Safari and Firefox get the plain frosted panel.

export function canDrawLiquidGlass(userAgent: string): boolean {
  if (/Firefox\/|FxiOS\//.test(userAgent)) return false;
  // Chrome on iOS is Safari underneath.
  if (/CriOS\/|EdgiOS\//.test(userAgent)) return false;
  return /Chrome\/|Chromium\/|Edg\//.test(userAgent);
}
