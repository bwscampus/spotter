import { PageFrame } from "@/components/shell/PageFrame";

// The landing page never shows the app header, signed in or not (Jed, Dec 1); it keeps the bottom bar.
export default function LandingLayout({ children }: LayoutProps<"/">) {
  return <PageFrame header={false}>{children}</PageFrame>;
}
