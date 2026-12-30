"use client";

import { APP_NAME } from "@/lib/brand";
import ErrorPage from "./error";
import "./globals.css";

/** The same page when the frame around every page is what broke: it draws its own document. */
export default function GlobalError(props: { error: unknown; retry: () => void }) {
  return (
    <html lang="en">
      <body>
        <title>{`Something went wrong · ${APP_NAME}`}</title>
        <ErrorPage {...props} />
      </body>
    </html>
  );
}
