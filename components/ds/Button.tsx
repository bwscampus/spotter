import Link from "next/link";
import type { ButtonHTMLAttributes, ComponentProps, Ref } from "react";

// =============================================================================
// Buttons in the new look (docs/DESIGN_HANDOFF.md, "Shared styles").
//
//   primary  stamp red. The one main action on a screen.
//   ink      black. The main action when red would mean "danger" (Leave).
//   outline  white with an ink border. Everything secondary.
//   danger   white with a red border. Opens a confirm; never deletes by itself.
//   text     underlined words. The quietest action (Cancel, Back).
//
// Every button is at least 44px tall, so it is easy to hit.
// =============================================================================

export type ButtonVariant = "primary" | "ink" | "outline" | "danger" | "text";

const BASE =
  "inline-flex min-h-11 shrink-0 cursor-pointer items-center justify-center gap-2 whitespace-nowrap font-sb-sans text-[15px] leading-none " +
  // Only the fill fades. The focus ring must appear at once.
  "transition-[background-color] duration-150 ease-out disabled:cursor-not-allowed";

// A link drawn as a button is never disabled, so hover is written as "not disabled".
const VARIANTS: Record<ButtonVariant, string> = {
  primary: "border-0 bg-sb-stamp px-[18px] font-semibold text-white no-underline not-disabled:hover:bg-sb-stamp-dark disabled:bg-sb-ink-3",
  ink: "border-0 bg-sb-ink px-[18px] font-semibold text-white no-underline not-disabled:hover:bg-sb-ink-2 disabled:bg-sb-ink-3",
  outline:
    "border-[1.5px] border-sb-ink bg-white px-3.5 font-semibold text-sb-ink no-underline not-disabled:hover:bg-sb-paper-2 " +
    "disabled:border-sb-rule-3 disabled:bg-sb-rule-2 disabled:text-sb-ink-2",
  danger:
    "border-[1.5px] border-sb-stamp bg-white px-3.5 font-semibold text-sb-stamp no-underline not-disabled:hover:bg-sb-paper-2 " +
    "disabled:border-sb-rule-3 disabled:bg-sb-rule-2 disabled:text-sb-ink-2",
  text: "border-0 bg-transparent px-1.5 font-medium text-sb-ink underline disabled:text-sb-ink-3",
};

/** The class names for a button, for the rare element that can't be a Button or ButtonLink. */
export function buttonClass(variant: ButtonVariant = "outline", extra = ""): string {
  return `${BASE} ${VARIANTS[variant]} ${extra}`.trim();
}

/** A real <button>. It is type="button" unless you say "submit". */
export function Button({
  variant = "outline",
  className = "",
  type = "button",
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: ButtonVariant; ref?: Ref<HTMLButtonElement> }) {
  return <button type={type} className={buttonClass(variant, className)} {...props} />;
}

/** A real link that looks like a button, for anything that goes to another page. */
export function ButtonLink({ variant = "outline", className = "", ...props }: ComponentProps<typeof Link> & { variant?: ButtonVariant }) {
  return <Link className={buttonClass(variant, className)} {...props} />;
}
