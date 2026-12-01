import type { Metadata } from "next";
import { PageFrame } from "@/components/shell/PageFrame";
import { APP_NAME } from "@/lib/brand";

export const metadata: Metadata = { title: { template: `%s · ${APP_NAME}`, default: APP_NAME } };

// Privacy, Terms, Contact and About: anyone can read them. The header shows
// with no tab underlined. Jed, Dec 1: everyone sees it until sign-in exists;
// then only signed-in visitors do, and this is the one place that changes.
export default function SiteLayout({ children }: LayoutProps<"/">) {
  return <PageFrame header>{children}</PageFrame>;
}
