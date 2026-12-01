import { expect, test, type Page } from "@playwright/test";
import { missingForPracticeCall } from "../playwright.config";
import { makeAccount, type TestAccount } from "./session";

// =============================================================================
// The shared components of the new look, in a real browser (build phase 1):
// who can open /dev/components, how the modal handles focus, that toasts come
// one at a time, that reduced motion turns motion off, and that everything you
// can click is big enough to hit.
// =============================================================================

const missing = missingForPracticeCall();
test.skip(missing.length > 0, `Skipped: the dev server only starts with ${missing.join(", ")}.`);

let admin: TestAccount;
let member: TestAccount;

test.beforeAll(async () => {
  admin = await makeAccount({ admin: true, name: "Dana Ortiz" });
  member = await makeAccount();
});

test.afterAll(async () => {
  await admin?.remove();
  await member?.remove();
});

async function openAsAdmin(page: Page, baseURL: string) {
  await admin.signIn(page.context(), baseURL);
  await page.goto("/dev/components");
  await expect(page.getByRole("heading", { level: 1, name: "COMPONENTS" })).toBeVisible();
}

test("only an admin can open the components page", async ({ page, context, baseURL }) => {
  await member.signIn(context, baseURL!);
  const response = await page.goto("/dev/components");
  expect(response?.status()).toBe(404);
  await expect(page.getByRole("heading", { level: 1, name: "COMPONENTS" })).toHaveCount(0);
});

test("the page draws its own header, not the old one", async ({ page, baseURL }) => {
  await openAsAdmin(page, baseURL!);
  // "Past games" is a link only the old header has.
  await expect(page.getByRole("link", { name: "Past games" })).toHaveCount(0);
  await expect(page.getByRole("navigation", { name: "App" }).first()).toBeVisible();
});

test("the modal starts on Cancel, ignores the backdrop, closes on Esc and gives focus back", async ({ page, baseURL }) => {
  await openAsAdmin(page, baseURL!);
  const opener = page.locator("#modal").getByRole("button", { name: "Delete team" });
  await opener.click();

  const dialog = page.getByRole("dialog", { name: "Delete Harbor Prep football?" });
  await expect(dialog).toBeVisible();
  await expect(dialog.getByRole("button", { name: "Cancel" })).toBeFocused();

  // A click on the dark backdrop, far from the dialog, does nothing.
  await page.mouse.click(5, 5);
  await expect(dialog).toBeVisible();
  await expect(page.getByTestId("modal-result")).toHaveText("Last answer: Nothing yet.");

  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
  await expect(opener).toBeFocused();

  // And the confirm button does confirm.
  await opener.click();
  await dialog.getByRole("button", { name: "Delete team" }).click();
  await expect(dialog).toBeHidden();
  await expect(page.getByTestId("modal-result")).toContainText("Deleted");
});

test("toasts show one at a time, success leaves by itself and an error stays", async ({ page, baseURL }) => {
  await openAsAdmin(page, baseURL!);
  const section = page.locator("#toasts");

  await section.getByRole("button", { name: "Success" }).click();
  await expect(page.getByText("Harbor Prep football saved.")).toBeVisible();

  // A new toast replaces the one showing.
  await section.getByRole("button", { name: "Error" }).click();
  await expect(page.getByText("Couldn't save your changes.")).toBeVisible();
  await expect(page.getByText("Harbor Prep football saved.")).toHaveCount(0);

  // Five seconds on, longer than any timed toast, the error is still there.
  await page.waitForTimeout(5000);
  await expect(page.getByText("Couldn't save your changes.")).toBeVisible();
  await page.getByRole("button", { name: "Dismiss" }).click();
  await expect(page.getByText("Couldn't save your changes.")).toHaveCount(0);

  // Info leaves after 4 seconds.
  await section.getByRole("button", { name: "Info" }).click();
  await expect(page.getByText("Draft saved.")).toBeVisible();
  await expect(page.getByText("Draft saved.")).toHaveCount(0, { timeout: 6000 });
});

test("a skeleton waits 300 ms before it shows", async ({ page, baseURL }) => {
  await openAsAdmin(page, baseURL!);
  const box = page.getByTestId("delayed-box");
  await expect(box.locator("table")).toBeVisible();

  await page.locator("#delayed").getByRole("button", { name: "Load again" }).click();
  // Straight after the click the box is empty, then the skeleton appears.
  await expect(box.locator("table")).toHaveCount(0, { timeout: 200 });
  await expect(box.locator("table")).toBeVisible({ timeout: 2000 });
});

test("the segmented control and the tabs work from the keyboard", async ({ page, baseURL }) => {
  await openAsAdmin(page, baseURL!);

  await page.getByRole("radio", { name: "Football" }).focus();
  await page.keyboard.press("ArrowRight");
  await expect(page.getByRole("radio", { name: "Basketball" })).toBeChecked();
  await expect(page.getByTestId("sport-picked")).toHaveText("Picked: Basketball");

  await page.getByRole("tab", { name: "ROSTER" }).focus();
  await page.keyboard.press("ArrowRight");
  await expect(page.getByRole("tab", { name: "STATS" })).toBeFocused();
  await expect(page.getByRole("tab", { name: "STATS" })).toHaveAttribute("aria-selected", "true");
  await expect(page.getByRole("tabpanel", { name: "STATS" })).toBeVisible();
  await expect(page.getByRole("tabpanel", { name: "ROSTER" })).toBeHidden();
});

test("motion is 150 ms, and off with reduced motion", async ({ page, baseURL }) => {
  await openAsAdmin(page, baseURL!);
  const button = page.locator("#buttons").getByRole("button", { name: "Save team" }).first();
  const duration = () => button.evaluate((element) => getComputedStyle(element).transitionDuration);

  expect(await duration()).toBe("0.15s");

  await page.emulateMedia({ reducedMotion: "reduce" });
  expect(await duration()).toBe("0s");

  // The toast's fade in is off too.
  await page.locator("#toasts").getByRole("button", { name: "Info" }).click();
  const toast = page.getByText("Draft saved.").locator("..");
  expect(await toast.evaluate((element) => getComputedStyle(element).animationName)).toBe("none");
});

test("keyboard focus is drawn with the highlighter and an ink ring", async ({ page, baseURL }) => {
  await openAsAdmin(page, baseURL!);
  const button = page.locator("#buttons").getByRole("button", { name: "Save team" }).first();
  // Tab, not a click: the ring is for keyboard focus.
  await page.locator("#buttons").getByRole("heading", { name: "BUTTONS" }).click();
  await page.keyboard.press("Tab");
  await expect(button).toBeFocused();
  const style = await button.evaluate((element) => {
    const computed = getComputedStyle(element);
    return { outline: `${computed.outlineWidth} ${computed.outlineStyle} ${computed.outlineColor}`, shadow: computed.boxShadow };
  });
  expect(style.outline).toBe("3px solid rgb(255, 233, 122)");
  expect(style.shadow).toContain("rgb(26, 25, 23) 0px 0px 0px 5px");
});

test("everything you can click or type in is at least 44px tall", async ({ page, baseURL }) => {
  await openAsAdmin(page, baseURL!);
  const small = await page.evaluate(() => {
    // Links inside a sentence or a list are exempt: they are text, not controls.
    const controls = document.querySelectorAll<HTMLElement>(
      ".sb button, .sb select, .sb input:not([type=radio]), .sb textarea, .sb label:has(input[type=radio]), .sb a:not(p a):not(li a)",
    );
    const found: string[] = [];
    for (const control of controls) {
      const box = control.getBoundingClientRect();
      // Hidden things, and the skip link until it has focus, have no size.
      if (box.width <= 1 || box.height <= 1) continue;
      if (box.height < 44) found.push(`${control.tagName.toLowerCase()} "${(control.textContent || control.getAttribute("aria-label") || "").trim().slice(0, 30)}" is ${Math.round(box.height)}px`);
    }
    return found;
  });
  expect(small).toEqual([]);
});
