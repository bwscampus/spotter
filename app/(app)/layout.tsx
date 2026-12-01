import type { Metadata } from "next";
import { PageFrame } from "@/components/shell/PageFrame";
import { APP_NAME } from "@/lib/brand";

export const metadata: Metadata = { title: { template: `%s · ${APP_NAME}`, default: APP_NAME } };

// Home, Teams and Games: signed-in pages, with the header. Not gated yet: sign-in doesn't exist.
export default function AppLayout({ children }: LayoutProps<"/">) {
  return <PageFrame header>{children}</PageFrame>;
}
