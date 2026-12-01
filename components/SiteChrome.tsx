"use client";

import { usePathname } from "next/navigation";
import { SiteHeader } from "@/components/SiteHeader";
import { placeFor } from "@/lib/ui/nav";

/**
 * The header above every page, from the root layout, so no page draws or
 * feeds its own. This is the old header, for the screens not rebuilt yet: the
 * live board and every page in the new look draw their own, so nothing is
 * drawn there (lib/ui/nav.ts).
 */
export function SiteChrome({ email }: { email: string | null }) {
  const place = placeFor(usePathname());
  if (!place.header) return null;
  const signedOut = email === null;
  return <SiteHeader current={signedOut ? null : place.current} email={signedOut ? null : email} />;
}
