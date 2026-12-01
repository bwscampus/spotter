import type { ButtonHTMLAttributes } from "react";
import { cn } from "@/lib/utils";

/**
 * The round account button in the header's top-right corner (SPEC, Home
 * header). It shows the person's initials. It opens nothing yet: the profile
 * window comes later (SPEC, Top-Right Corner Profile).
 */
export function ProfileButton({ initials, className, type = "button", ...props }: ButtonHTMLAttributes<HTMLButtonElement> & { initials: string }) {
  return (
    <button
      type={type}
      aria-label="Your account"
      className={cn(
        "frosted-strong inline-flex size-12 shrink-0 items-center justify-center rounded-pill text-body font-medium text-slate transition-[background-color,color] duration-200 hover:bg-surface hover:text-ink",
        className,
      )}
      {...props}
    >
      <span aria-hidden="true">{initials}</span>
    </button>
  );
}
