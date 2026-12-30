import type { Metadata } from "next";
import { Albert_Sans } from "next/font/google";
import { DropGuard } from "@/components/shell/DropGuard";
import { TouchHint } from "@/components/shell/TouchHint";
import { APP_NAME } from "@/lib/brand";
import { NO_FLASH_SCRIPT } from "@/lib/displayMode";
import "./globals.css";

// Albert Sans, light to medium: the design system's one typeface (docs/DECISIONS.md).
const albertSans = Albert_Sans({
  variable: "--font-sans",
  subsets: ["latin"],
  weight: ["300", "400", "500"],
});

export const metadata: Metadata = {
  title: APP_NAME,
  description: "An announcer's spotting board that opens a player's card the moment you say the name.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    // The no-flash script may set data-mode before React runs, hence suppressHydrationWarning on <html> only.
    // data-record-events: the e2e run that checks analytics records from localhost too (lib/analytics/track.ts).
    <html
      lang="en"
      className={`${albertSans.variable} h-full antialiased`}
      suppressHydrationWarning
      {...(process.env.RECORD_EVENTS === "1" ? { "data-record-events": "" } : {})}
    >
      <head>
        {/* Night booth before the first paint (lib/displayMode.ts). */}
        <script dangerouslySetInnerHTML={{ __html: NO_FLASH_SCRIPT }} />
      </head>
      <body className="flex min-h-full flex-col">
        {children}
        <TouchHint />
        <DropGuard />
      </body>
    </html>
  );
}
