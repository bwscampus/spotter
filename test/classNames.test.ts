import { describe, expect, it } from "vitest";
import { cn } from "@/lib/utils";

// The design system's text sizes (app/globals.css: text-body ... text-hero)
// are sizes, not colors. A merge that mistook one for a color dropped the
// white label of the primary "+ Create game" button on Games, leaving dark
// ink on deep azure (contrast audit, Dec 3).

describe("cn keeps text sizes and text colors apart", () => {
  it("a size passed in doesn't remove the button's white text", () => {
    expect(cn("bg-azure text-on-azure", "min-h-14 px-8 text-lead").split(" ")).toEqual(expect.arrayContaining(["text-on-azure", "text-lead"]));
  });

  it("a color passed in doesn't remove the size", () => {
    expect(cn("text-body text-ink", "text-slate").split(" ").sort()).toEqual(["text-body", "text-slate"]);
  });

  it.each(["body", "lead", "title", "heading", "display", "hero"])("text-%s still replaces another size", (size) => {
    expect(cn("text-body text-ink", `text-${size}`).split(" ").sort()).toEqual([`text-${size}`, "text-ink"].sort());
  });
});

describe("cn knows the design system's radii and spacing", () => {
  it.each([
    ["rounded-pill", "rounded-tile"],
    ["rounded-glass", "rounded-md"],
    ["px-gutter", "px-4"],
    ["pt-2", "pt-block"],
    ["mt-block", "mt-section"],
  ])("%s is replaced by %s", (first, second) => {
    expect(cn(first, second)).toBe(second);
  });
});
