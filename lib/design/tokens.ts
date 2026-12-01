// The design system's tokens as data, for /dev/styleguide and the tests.
// app/globals.css is where they live; test/designSystem.test.ts fails if the
// two disagree, or if any text pair falls under 4.5:1 in either mode.

export type Mode = "light" | "night";

export type ColorToken = { name: string; label: string; use: string; light: string; night: string; fillOnly?: boolean };

export const colorTokens: ColorToken[] = [
  { name: "page", label: "Background", use: "Every page", light: "#f5f7fa", night: "#e6ded1" },
  { name: "surface", label: "Surface", use: "Tiles, the upload row, menus", light: "#ffffff", night: "#f0e9de" },
  { name: "ink", label: "Ink", use: "Text", light: "#0e1116", night: "#1d1912" },
  { name: "slate", label: "Slate", use: "Secondary text", light: "#323a46", night: "#463e31" },
  { name: "rule", label: "Rule", use: "Quiet lines: rows, dividers, tile borders", light: "#c4cbd6", night: "#c3b6a2", fillOnly: true },
  { name: "edge", label: "Edge", use: "Edges of controls: inputs, switches, the upload row", light: "#7d8797", night: "#80745f", fillOnly: true },
  { name: "azure", label: "Deep azure", use: "Buttons and links", light: "#0763a6", night: "#0a5a94" },
  { name: "azure-hover", label: "Deep azure, pressed", use: "Hover on azure buttons", light: "#055188", night: "#084a7a" },
  { name: "signal", label: "Signal azure", use: "Live, focus, graphs. Fill only, never text", light: "#1e9bf0", night: "#1e9bf0", fillOnly: true },
  { name: "warning", label: "Warning", use: "Stale data", light: "#b4530a", night: "#9a4508" },
  { name: "danger", label: "Danger", use: "Delete and errors", light: "#b42318", night: "#9e1f15" },
];

/** Text-on-background pairs that must reach 4.5:1 in both modes. */
export const textPairs: [text: string, background: string][] = [
  ["ink", "page"],
  ["ink", "surface"],
  ["slate", "page"],
  ["slate", "surface"],
  ["azure", "page"],
  ["azure", "surface"],
  ["warning", "page"],
  ["warning", "surface"],
  ["danger", "page"],
  ["danger", "surface"],
];

/** Edges of controls against what they sit on: 3:1 (WCAG 1.4.11), in both modes. */
export const edgePairs: [edge: string, background: string][] = [
  ["edge", "page"],
  ["edge", "surface"],
];

export const onAzure = "#ffffff";

export const typeScale = [
  { token: "hero", px: 60, use: "One per page at most: the welcome line" },
  { token: "display", px: 44, use: "Big numbers" },
  { token: "heading", px: 32, use: "Page titles, the game in a panel" },
  { token: "title", px: 24, use: "Section titles, the name" },
  { token: "lead", px: 20, use: "An opening sentence" },
  { token: "body", px: 18, use: "Everything else. Nothing is smaller" },
] as const;

export const spacing = [
  { token: "gutter", px: 32, use: "Page side padding" },
  { token: "block", px: 56, use: "Between groups in a section" },
  { token: "section", px: 112, use: "Between sections" },
] as const;

export const radii = [
  { token: "pill", value: "9999px", use: "Buttons, bars, switches" },
  { token: "glass", value: "28px", use: "Glass panels" },
  { token: "tile", value: "16px", use: "Tiles and the upload row" },
] as const;

/** WCAG relative luminance contrast between two #rrggbb colours. */
export function contrast(a: string, b: string): number {
  const lum = (hex: string) => {
    const [r, g, bl] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
    return 0.2126 * r + 0.7152 * g + 0.0722 * bl;
  };
  const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

export function tokenValue(name: string, mode: Mode): string {
  const token = colorTokens.find((t) => t.name === name);
  if (!token) throw new Error(`No colour token "${name}"`);
  return token[mode];
}
