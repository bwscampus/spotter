"use client";

import { useEffect } from "react";
import { Button, buttonClass } from "@/components/ds/Button";
import { DeadEnd } from "@/components/shell/DeadEnd";
import { HOME_PATH } from "@/lib/nav";

/** A page that broke while drawing. Home is a plain link, so it loads fresh instead of carrying the broken page along. */
export default function ErrorPage({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);
  return (
    <DeadEnd title="Something went wrong" line="Your teams and games are saved. Try this page again, or go back to Home.">
      <Button onClick={() => retry()}>Try again</Button>
      <a href={HOME_PATH} className={buttonClass("glass")}>
        Home
      </a>
    </DeadEnd>
  );
}
