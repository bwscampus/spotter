import Link from "next/link";
import type { ButtonHTMLAttributes, ComponentProps } from "react";
import { cn } from "@/lib/utils";
import { Spinner } from "./Spinner";

// Three kinds, so a screen has one obvious action:
// - primary: filled deep azure. One per area at most.
// - glass: frosted, for the other actions beside it. On hover it turns a
//   slightly darker gray, so the mouse always shows what it's on (Jed, Dec 2).
// - quiet: text only, for low-stakes actions.
// Every button is at least 48px tall and 18px text.
export type ButtonVariant = "primary" | "glass" | "quiet";

const base =
  "inline-flex min-h-12 items-center justify-center gap-2 rounded-pill text-body transition-[background-color,color,border-color] duration-200 disabled:pointer-events-none disabled:opacity-50 [&_svg]:size-5 [&_svg]:shrink-0";

const variants: Record<ButtonVariant, string> = {
  primary: "bg-azure px-6 font-medium text-on-azure hover:bg-azure-hover",
  glass: "frosted-strong px-6 text-ink hover:bg-ink/[0.07]",
  quiet: "px-3 text-azure underline-offset-4 hover:underline",
};

export function buttonClass(variant: ButtonVariant = "primary", className?: string): string {
  return cn(base, variants[variant], className);
}

/**
 * `working`: the button's action is under way. It shows a slow ring beside its
 * label (Jed, Dec 1: never a frozen screen), is busy for screen readers, and
 * can't be pressed again.
 */
export function Button({
  variant = "primary",
  className,
  type = "button",
  working = false,
  disabled,
  children,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: ButtonVariant; working?: boolean }) {
  return (
    <button
      type={type}
      className={buttonClass(variant, cn(working && "disabled:opacity-90", className))}
      disabled={disabled || working}
      aria-busy={working || undefined}
      {...props}
    >
      {working ? <Spinner /> : null}
      {children}
    </button>
  );
}

export function ButtonLink({ variant = "primary", className, ...props }: ComponentProps<typeof Link> & { variant?: ButtonVariant }) {
  return <Link className={buttonClass(variant, className)} {...props} />;
}
