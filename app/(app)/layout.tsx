import type { Metadata } from "next";
import { PageFrame } from "@/components/shell/PageFrame";
import { SessionHeader } from "@/components/shell/SessionHeader";
import { APP_NAME } from "@/lib/brand";

export const metadata: Metadata = { title: { template: `%s · ${APP_NAME}`, default: APP_NAME } };

// Home, Teams and Games: signed-in pages. proxy.ts sends a signed-out visitor to sign-in first.
export default function AppLayout({ children }: LayoutProps<"/">) {
  return <PageFrame header={<SessionHeader signedOut="plain" />}>{children}</PageFrame>;
}
