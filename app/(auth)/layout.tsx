import type { Metadata } from "next";
import { PageFrame } from "@/components/shell/PageFrame";
import { SessionBottomBar } from "@/components/shell/SessionBottomBar";
import { APP_NAME } from "@/lib/brand";

export const metadata: Metadata = { title: { template: `%s · ${APP_NAME}`, default: APP_NAME } };

// Sign-in and the old emailed-link addresses: signed-out pages, so no header (Jed, Dec 1).
export default function AuthLayout({ children }: LayoutProps<"/">) {
  return <PageFrame footer={<SessionBottomBar />}>{children}</PageFrame>;
}
