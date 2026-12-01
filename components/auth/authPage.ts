import { redirect } from "next/navigation";
import { safeNext } from "@/lib/auth/next";
import { getViewer } from "@/lib/server/auth";
import { HOME_PATH } from "@/lib/ui/nav";

// Typed by hand rather than with PageProps, which only exists once `next build`
// has generated route types, so `tsc` on a fresh clone would fail.
export type AuthPageProps = { searchParams: Promise<Record<string, string | string[] | undefined>> };

/**
 * What Sign in and Create account both do first: someone already signed in
 * goes straight on, and a booth invite to return to is read from the address
 * (only the few paths lib/auth/next.ts allows, so this is no open redirect).
 * Call it outside any try: redirect() works by throwing.
 */
export async function signedOutOnly(searchParams: AuthPageProps["searchParams"]) {
  const query = await searchParams;
  const next = safeNext(query.next);
  const viewer = await getViewer();
  if (viewer.status === "approved" || viewer.status === "waiting") redirect(next ?? HOME_PATH);
  return { query, next };
}
