import type { Metadata } from "next";
import { Albert_Sans } from "next/font/google";
import { TouchHint } from "@/components/shell/TouchHint";
import { APP_NAME } from "@/lib/brand";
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
    <html lang="en" className={`${albertSans.variable} h-full antialiased`}>
      <body className="flex min-h-full flex-col">
        {children}
        <TouchHint />
      </body>
    </html>
  );
}
