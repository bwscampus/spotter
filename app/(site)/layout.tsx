import type { Metadata } from "next";
import { PageFrame } from "@/components/shell/PageFrame";
import { SessionHeader } from "@/components/shell/SessionHeader";
import { SessionBottomBar } from "@/components/shell/SessionBottomBar";
import { APP_NAME } from "@/lib/brand";

export const metadata: Metadata = { title: { template: `%s · ${APP_NAME}`, default: APP_NAME } };

// Privacy, Terms, Contact and About: anyone can read them. The header shows,
// with no tab underlined, only to a signed-in visitor (Jed, Dec 1).
export default function SiteLayout({ children }: LayoutProps<"/">) {
  return (
    <PageFrame header={<SessionHeader signedOut="none" />} footer={<SessionBottomBar />}>
      {children}
    </PageFrame>
  );
}
