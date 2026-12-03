import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";

/**
 * The round account button in the header's top-right corner (SPEC, Home
 * header). It shows the person's initials. ProfileWindow (components/profile) makes it open the
 * account window; it takes a ref, so a dialog can use it as its trigger.
 */
export function ProfileButton({ initials, className, type = "button", ...props }: ComponentProps<"button"> & { initials: string }) {
  return (
    <button
      type={type}
      aria-label="Your account"
      className={cn(
        "frosted-strong inline-flex size-12 shrink-0 items-center justify-center rounded-pill text-body font-medium text-slate transition-[background-color,color] duration-200 hover:bg-ink/[0.07] hover:text-ink",
        className,
      )}
      {...props}
    >
      <span aria-hidden="true">{initials}</span>
    </button>
  );
}
