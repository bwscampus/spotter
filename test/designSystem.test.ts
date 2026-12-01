import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { createElement as h } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { Button, ButtonLink } from "@/components/ds/Button";
import { EmptyState } from "@/components/ds/EmptyState";
import { ErrorSummary, errorSummaryHeading } from "@/components/ds/ErrorSummary";
import { SelectField, TextField } from "@/components/ds/Field";
import { ConfirmModal } from "@/components/ds/Modal";
import { OfflineNotice } from "@/components/ds/OfflineBanner";
import { Segmented } from "@/components/ds/Segmented";
import { TableSkeleton } from "@/components/ds/Skeleton";
import { Band } from "@/components/ds/Surface";
import { Table, Td, Th } from "@/components/ds/Table";
import { TabLinks, TabPanel, Tabs } from "@/components/ds/Tabs";
import { ToastProvider } from "@/components/ds/Toast";
import { AppHeader } from "@/components/layout/AppHeader";
import { SiteFooter } from "@/components/layout/SiteFooter";
import { SiteHeader } from "@/components/layout/SiteHeader";
import { APP_NAME } from "@/lib/brand";
import { initialsFor } from "@/lib/ui/initials";
import { BOARD_TOAST_MS, TOAST_MS } from "@/lib/ui/toast";

// =============================================================================
// The new look's tokens and shared components (build phase 1). These hold the
// rules from Jed's prompt: the exact colours, contrast of 4.5:1 or better,
// real buttons, links, inputs and labels, 44px targets, and reduced motion.
// =============================================================================

const CSS = readFileSync("app/globals.css", "utf8");

/** The value of one --color-sb-* token in app/globals.css. */
function token(name: string): string {
  const match = CSS.match(new RegExp(`--color-sb-${name}:\\s*(#[0-9a-fA-F]{6});`));
  if (!match) throw new Error(`no token --color-sb-${name}`);
  return match[1].toLowerCase();
}

/** WCAG contrast between two #rrggbb colours. */
function contrast(a: string, b: string): number {
  const luminance = (hex: string) => {
    const [r, g, blue] = [1, 3, 5].map((at) => {
      const channel = parseInt(hex.slice(at, at + 2), 16) / 255;
      return channel <= 0.03928 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * r + 0.7152 * g + 0.0722 * blue;
  };
  const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (light + 0.05) / (dark + 0.05);
}

describe("the tokens", () => {
  it("are the colours Jed named", () => {
    expect(token("paper")).toBe("#f3efe6");
    expect(token("ink")).toBe("#1a1917");
    expect(token("stamp")).toBe("#b3261e");
    expect(token("highlighter")).toBe("#ffe97a");
    expect(token("warn-fill")).toBe("#fff4db");
    expect(token("warn")).toBe("#b54708");
  });

  it("have the hard shadow: 6px 6px, no blur, ink", () => {
    expect(CSS).toMatch(/--shadow-sb-hard:\s*6px 6px 0 var\(--color-sb-ink\);/);
  });

  it("name all four fonts, with Atkinson for the board", () => {
    expect(CSS).toContain("--font-sb-sans: var(--font-plex-sans)");
    expect(CSS).toContain("--font-sb-cond: var(--font-plex-cond)");
    expect(CSS).toContain("--font-sb-mono: var(--font-plex-mono)");
    expect(CSS).toContain("--font-sb-board: var(--font-atkinson)");
    const fonts = readFileSync("components/appFont.ts", "utf8");
    for (const face of ["IBM_Plex_Sans(", "IBM_Plex_Sans_Condensed(", "IBM_Plex_Mono(", "Atkinson_Hyperlegible_Next("]) expect(fonts).toContain(face);
  });

  it("have no team colours: those are data", () => {
    for (const teamColor of ["#1b2a4a", "#6e1a2b", "#1f5b3a"]) expect(CSS.toLowerCase()).not.toContain(teamColor);
  });

  it("turn motion off for people who ask for less", () => {
    const rule = CSS.slice(CSS.indexOf("@media (prefers-reduced-motion: reduce)"));
    expect(rule).toContain("transition: none !important");
    expect(rule).toContain("animation: none !important");
  });

  it("draw keyboard focus with an ink ring, since yellow alone can't be seen on paper", () => {
    expect(CSS).toMatch(/\.sb :focus-visible[\s\S]*?outline: 3px solid var\(--color-sb-highlighter\)[\s\S]*?box-shadow: 0 0 0 5px var\(--color-sb-ink\)/);
    expect(contrast(token("ink"), token("paper"))).toBeGreaterThan(3);
    expect(contrast(token("highlighter"), token("paper"))).toBeLessThan(3);
  });
});

describe("contrast is 4.5:1 or better for every text pair the components use", () => {
  const WHITE = "#ffffff";
  const pairs: Array<[string, string, string]> = [
    ["ink on paper", token("ink"), token("paper")],
    ["ink on the toolbar", token("ink"), token("paper-2")],
    ["quieter text on paper", token("ink-2"), token("paper")],
    ["hints on paper", token("ink-3"), token("paper")],
    ["hints on white", token("ink-3"), WHITE],
    ["white on a primary button", WHITE, token("stamp")],
    ["white on a primary button's hover", WHITE, token("stamp-dark")],
    ["white on an ink button", WHITE, token("ink")],
    ["white on a disabled primary button", WHITE, token("ink-3")],
    ["an error on paper", token("stamp"), token("paper")],
    ["an error on white", token("stamp"), WHITE],
    ["ink on the error summary", token("ink"), token("stamp-fill")],
    ["a danger button's hover", token("stamp"), token("paper-2")],
    ["a warning tag on white", token("warn"), WHITE],
    ["a warning on its fill", token("warn"), token("warn-fill")],
    ["an ok tag on white", token("ok"), WHITE],
    ["white on a toast's ok mark", WHITE, token("ok")],
    ["ink on the highlighter", token("ink"), token("highlighter")],
    ["a disabled field's text", token("ink-2"), token("rule-2")],
    ["a band's label", token("paper"), token("ink")],
  ];
  for (const [what, text, background] of pairs) {
    it(what, () => expect(contrast(text, background)).toBeGreaterThanOrEqual(4.5));
  }
});

describe("the components are real elements", () => {
  it("a Button is a <button type=button>, 44px tall", () => {
    const html = renderToStaticMarkup(h(Button, { variant: "primary" }, "Save team"));
    expect(html).toMatch(/^<button type="button" class="[^"]*\bmin-h-11\b[^"]*">Save team<\/button>$/);
    expect(renderToStaticMarkup(h(Button, { disabled: true }, "Save"))).toContain(' disabled=""');
  });

  it("a ButtonLink is a real link", () => {
    const html = renderToStaticMarkup(h(ButtonLink, { href: "/teams/new", variant: "primary" }, "Add team"));
    expect(html).toMatch(/^<a [^>]*href="\/teams\/new"[^>]*>Add team<\/a>$/);
    expect(html).toContain("min-h-11");
  });

  it("a field's label points at its input, and the input at its hint", () => {
    const html = renderToStaticMarkup(h(TextField, { id: "school", label: "School", hint: "As it reads on the roster." }));
    expect(html).toContain('<label for="school"');
    expect(html).toMatch(/<input id="school"[^>]*aria-describedby="school-hint"/);
    expect(html).toContain('<p id="school-hint"');
    expect(html).not.toContain("aria-invalid");
  });

  it("an error is words and a red border, tied to the control", () => {
    const html = renderToStaticMarkup(h(SelectField, { id: "home", label: "Home team", error: "Pick a home team.", children: h("option", null, "Pick a team") }));
    expect(html).toMatch(/<select id="home"[^>]*class="[^"]*border-sb-stamp[^"]*"[^>]*aria-invalid="true"[^>]*aria-describedby="home-error"/);
    expect(html).toContain('<p id="home-error"');
    expect(html).toContain("Pick a home team.");
  });

  it("keeps a caller's own aria-describedby beside the hint and error", () => {
    const html = renderToStaticMarkup(h(TextField, { id: "headline", label: "Headline", error: "Too long.", "aria-describedby": "headline-count" }));
    expect(html).toContain('aria-describedby="headline-count headline-error"');
  });

  it("never points a control at a hint or error that isn't on the page", () => {
    const html = renderToStaticMarkup(h(TextField, { id: "plain", label: "Site" }));
    expect(html).not.toContain("aria-describedby");
  });

  it("the error summary links each problem to its field", () => {
    const one = renderToStaticMarkup(h(ErrorSummary, { errors: [{ fieldId: "home", message: "Pick a home team." }] }));
    expect(one).toContain('role="alert"');
    expect(one).toContain("Fix this to continue:");
    expect(one).toContain('<a href="#home"');
    expect(errorSummaryHeading(2)).toBe("Fix 2 things to continue:");
    expect(renderToStaticMarkup(h(ErrorSummary, { errors: [] }))).toBe("");
  });

  it("a segmented control is a group of radio buttons with labels", () => {
    const html = renderToStaticMarkup(
      h(Segmented, {
        label: "Sport",
        name: "sport",
        options: [
          { value: "football", label: "Football" },
          { value: "basketball", label: "Basketball" },
        ],
        value: "basketball",
        onChange: () => {},
      }),
    );
    expect(html).toContain("<fieldset");
    expect(html).toContain("<legend");
    expect(html.match(/<input type="radio"/g)).toHaveLength(2);
    const radios = html.match(/<input type="radio"[^>]*>/g) ?? [];
    expect(radios.every((radio) => radio.includes('name="sport"'))).toBe(true);
    expect(radios.filter((radio) => radio.includes('checked=""'))).toHaveLength(1);
    expect(radios.find((radio) => radio.includes('checked=""'))).toContain('value="basketball"');
    expect(html.match(/<label /g)).toHaveLength(2);
    expect(html).toContain("min-h-11");
  });

  it("tabs are a tab list of buttons, with only the current one in the Tab order", () => {
    const tabs = [
      { id: "roster", label: "ROSTER" },
      { id: "stats", label: "STATS" },
    ];
    const html = renderToStaticMarkup(h(Tabs, { label: "Team", idBase: "team", tabs, value: "stats", onChange: () => {} }));
    expect(html).toContain('role="tablist"');
    expect(html).toMatch(/<button type="button" role="tab" id="team-tab-stats" aria-selected="true" aria-controls="team-panel-stats" tabindex="0"/);
    expect(html).toMatch(/id="team-tab-roster" aria-selected="false" aria-controls="team-panel-roster" tabindex="-1"/);
    const panel = renderToStaticMarkup(h(TabPanel, { idBase: "team", id: "roster", current: false, children: "Roster" }));
    expect(panel).toMatch(/role="tabpanel" id="team-panel-roster" aria-labelledby="team-tab-roster" hidden=""/);
  });

  it("link tabs mark the current page", () => {
    const html = renderToStaticMarkup(
      h(TabLinks, {
        label: "Games",
        tabs: [
          { href: "/games", label: "UPCOMING", current: true },
          { href: "/games?tab=past", label: "PAST", current: false },
        ],
      }),
    );
    expect(html).toMatch(/<a [^>]*aria-current="page"[^>]*href="\/games"|<a [^>]*href="\/games"[^>]*aria-current="page"/);
    expect(html.match(/aria-current/g)).toHaveLength(1);
  });

  it("the confirm modal is the browser's own dialog, named by its question, with Cancel before the action", () => {
    const html = renderToStaticMarkup(
      h(ConfirmModal, {
        open: false,
        tone: "danger",
        band: "DELETE TEAM",
        title: "Delete Harbor Prep football?",
        confirmLabel: "Delete team",
        onConfirm: () => {},
        onClose: () => {},
        children: "You can't undo it.",
      }),
    );
    expect(html).toMatch(/^<dialog aria-labelledby="([^"]+)"/);
    const titleId = html.match(/^<dialog aria-labelledby="([^"]+)"/)![1];
    expect(html).toContain(`<h2 id="${titleId}"`);
    expect(html.indexOf(">Cancel<")).toBeGreaterThan(0);
    expect(html.indexOf(">Cancel<")).toBeLessThan(html.indexOf(">Delete team<"));
    // Opened with showModal(), which is what blocks the page behind it and makes Esc close it.
    const source = readFileSync("components/ds/Modal.tsx", "utf8");
    expect(source).toContain("element.showModal()");
    expect(source).toContain("cancel.current?.focus()");
    expect(source).not.toMatch(/onClick=\{[^}]*\}\s*(?=[^>]*<dialog)/);
  });

  it("a table has a caption for screen readers and real column headers", () => {
    const html = renderToStaticMarkup(
      h(Table, {
        caption: "Teams",
        children: [
          h("thead", { key: "head" }, h("tr", null, h(Th, null, "TEAM"), h(Th, { numeric: true }, "PLAYERS"))),
          h("tbody", { key: "body" }, h("tr", null, h(Td, null, "Harbor Prep"), h(Td, { numeric: true }, "48"))),
        ],
      }),
    );
    expect(html).toContain('<caption class="sr-only">Teams</caption>');
    expect(html.match(/<th scope="col"/g)).toHaveLength(2);
    expect(html).toMatch(/<th scope="col" class="[^"]*\bsticky\b[^"]*\btop-0\b/);
    expect(html).toMatch(/<td class="[^"]*\bh-11\b[^"]*font-sb-mono[^"]*">48<\/td>/);
  });

  it("a team's colour arrives as a value on the band, not as a token", () => {
    expect(renderToStaticMarkup(h(Band, { teamColor: "#6E1A2B", children: "HARBOR PREP" }))).toContain("background-color:#6E1A2B");
  });

  it("the skeleton says it is loading and has no shimmer", () => {
    const html = renderToStaticMarkup(h(TableSkeleton, { columns: ["TEAM", "SPORT"], rows: 3 }));
    expect(html).toContain('role="status" aria-busy="true" aria-label="Loading"');
    expect(html.match(/<tr>/g)).toHaveLength(4);
    expect(html).not.toMatch(/animate-|transition/);
  });

  it("empty states and the offline banner say the designs' words", () => {
    expect(renderToStaticMarkup(h(EmptyState, { glyph: "+", title: "No teams yet", children: "Upload a roster to add your first team." }))).toContain("<h2");
    expect(renderToStaticMarkup(h(OfflineNotice))).toContain("You&#x27;re offline.");
  });

  it("toasts live in two regions that are always on the page", () => {
    const html = renderToStaticMarkup(h(ToastProvider, null, "page"));
    expect(html).toContain('<div role="status"></div>');
    expect(html).toContain('<div role="alert"></div>');
  });
});

describe("toast timings", () => {
  it("are 4 s for success and info, 6 s for undo, 3 s on the board, and errors stay", () => {
    expect(TOAST_MS).toEqual({ success: 4000, info: 4000, undo: 6000, error: null });
    expect(BOARD_TOAST_MS).toBe(3000);
  });

  it("show one toast at a time: the provider holds a single toast, not a list", () => {
    const source = readFileSync("components/ds/Toast.tsx", "utf8");
    expect(source).toContain("useState<ShownToast | null>(null)");
  });
});

describe("the headers and footer", () => {
  it("the app header goes to the four places, marks the current one, and takes its name from APP_NAME", () => {
    const html = renderToStaticMarkup(h(AppHeader, { active: "teams", userName: "Jed Sandler" }));
    for (const href of ["/home", "/teams", "/games", "/settings", "/games/new"]) expect(html).toContain(`href="${href}"`);
    expect(html).toMatch(/<a [^>]*aria-current="page"[^>]*>Teams<\/a>/);
    expect(html.match(/aria-current/g)).toHaveLength(1);
    expect(html).toContain(`>${APP_NAME.toUpperCase()}</a>`);
    expect(html).toContain('aria-label="Account: Jed Sandler"');
    expect(html).toContain(">JS</a>");
  });

  it("the app header drops New game where it would go nowhere", () => {
    expect(renderToStaticMarkup(h(AppHeader, { active: "games", showNew: false }))).not.toContain("New game");
  });

  it("the site header says Try it free, never Get the app", () => {
    const html = renderToStaticMarkup(h(SiteHeader, { active: "how" }));
    for (const href of ["/how-it-works", "/demo", "/#faq", "/sign-in", "/sign-up?from=header"]) expect(html).toContain(`href="${href}"`);
    expect(html).toContain("Try it free");
    expect(html).not.toMatch(/get the app|install/i);
    expect(html).toMatch(/aria-current="page"[^>]*>How it works<\/a>|>How it works<\/a>/);
  });

  it("the site header gives someone signed in a way to their own Home, not Sign in", () => {
    const html = renderToStaticMarkup(h(SiteHeader, { signedIn: true }));
    expect(html).toContain('href="/home"');
    expect(html).not.toContain("Sign in");
    expect(html).not.toContain("Try it free");
  });

  it("the footer keeps the legal name a placeholder", () => {
    const html = renderToStaticMarkup(h(SiteFooter));
    for (const href of ["/privacy", "/terms", "/contact"]) expect(html).toContain(`href="${href}"`);
    expect(html).toContain("[PLACEHOLDER: name]");
  });

  it("initials come from the name, and say YOU without one", () => {
    expect(initialsFor("Jed Sandler")).toBe("JS");
    expect(initialsFor("  dana   ortiz reyes ")).toBe("DR");
    expect(initialsFor("Jed")).toBe("J");
    expect(initialsFor("")).toBe("YOU");
    expect(initialsFor(null)).toBe("YOU");
  });
});

describe("house rules across every new component file", () => {
  const files = [...readdirSync("components/ds").map((name) => join("components/ds", name)), ...readdirSync("components/layout").map((name) => join("components/layout", name))];

  it("square corners: nothing is rounded", () => {
    for (const file of files) expect(readFileSync(file, "utf8"), file).not.toMatch(/\brounded/);
  });

  it("no pulse or shimmer, and motion only between 150 and 250 ms", () => {
    for (const file of files) {
      const text = readFileSync(file, "utf8");
      expect(text, file).not.toMatch(/animate-(pulse|spin|ping|bounce)/);
      for (const match of text.matchAll(/\bduration-(\d+)/g)) {
        expect(Number(match[1]), `${file} duration-${match[1]}`).toBeGreaterThanOrEqual(150);
        expect(Number(match[1]), `${file} duration-${match[1]}`).toBeLessThanOrEqual(250);
      }
    }
  });

  it("the product name is never typed out", () => {
    for (const file of files) expect(readFileSync(file, "utf8"), file).not.toMatch(/statcast/i);
  });
});

describe("/dev/components", () => {
  it("is for admins only: anyone else gets not found", () => {
    const source = readFileSync("app/dev/components/page.tsx", "utf8");
    expect(source).toContain("if (!viewer.user?.isAdmin) notFound();");
  });
});
