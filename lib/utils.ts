import { createCn } from "cn/config";

// Class merging that knows the design system's own text sizes (app/globals.css,
// text-body to text-hero). Without them, a size like `text-lead` reads as a
// text color and removes the real one: the "+ Create game" button lost its
// white label that way (test/classNames.test.ts).
export const cn = createCn({
  extend: { classGroups: { "font-size": [{ text: ["body", "lead", "title", "heading", "display", "hero"] }] } },
});
