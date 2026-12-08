import { createCn } from "cn/config";

// Class merging that knows the design system's own tokens (app/globals.css):
// the text sizes (text-body to text-hero), the radii (pill, glass, tile) and
// the spacing (gutter, block, section). Without them, a size like `text-lead`
// reads as a text color and removes the real one (the "+ Create game" button
// lost its white label that way), and `rounded-tile` or `px-gutter` never
// replace another radius or padding (test/classNames.test.ts).
export const cn = createCn({
  extend: {
    theme: { radius: ["pill", "glass", "tile"], spacing: ["gutter", "block", "section"] },
    classGroups: { "font-size": [{ text: ["body", "lead", "title", "heading", "display", "hero"] }] },
  },
});
