import type { Metadata } from "next";
import { PageFrame } from "@/components/shell/PageFrame";
import { SessionHeader } from "@/components/shell/SessionHeader";
import { APP_NAME } from "@/lib/brand";

export const metadata: Metadata = { title: { template: `%s · ${APP_NAME}`, default: APP_NAME } };

// /admin: the same frame as the signed-in pages, but not one of them. proxy.ts
// doesn't send anyone to sign-in from here; the page itself is a 404 for
// anyone but an admin, so it never admits it exists.
export default function AdminLayout({ children }: LayoutProps<"/">) {
  return <PageFrame header={<SessionHeader signedOut="plain" />}>{children}</PageFrame>;
}
