import { BottomBar } from "@/components/ds/Chrome";
import { PageFrame } from "@/components/shell/PageFrame";
import { FRONT_PATH } from "@/lib/nav";

// The landing page never shows the app header, signed in or not (Jed, Dec 1); it keeps the bottom bar, whose name goes here.
export default function LandingLayout({ children }: LayoutProps<"/">) {
  return <PageFrame footer={<BottomBar nameHref={FRONT_PATH} />}>{children}</PageFrame>;
}
