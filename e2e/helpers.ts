import type { Page } from "@playwright/test";

// Checks shared by the browser tests.

/** Visible text elements whose computed size is under 18px. */
export async function smallText(page: Page): Promise<string[]> {
  return page.evaluate(() =>
    [...document.querySelectorAll("body *")]
      .filter((el) => {
        if (el.closest("script, style, nextjs-portal")) return false;
        const hasText = [...el.childNodes].some((n) => n.nodeType === Node.TEXT_NODE && n.textContent?.trim());
        const rect = el.getBoundingClientRect();
        return hasText && rect.width > 0 && rect.height > 0 && parseFloat(getComputedStyle(el).fontSize) < 18;
      })
      .map((el) => `${el.tagName} ${getComputedStyle(el).fontSize} "${el.textContent?.trim().slice(0, 30)}"`),
  );
}

/** How far the page scrolls sideways (0 or less: not at all). */
export async function sideScroll(page: Page): Promise<number> {
  return page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
}
