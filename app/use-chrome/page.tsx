import type { Metadata } from "next";
import Link from "next/link";
import { buttonClass } from "@/components/ds/Button";
import { Band, Box } from "@/components/ds/Surface";
import { Table, Td, Th } from "@/components/ds/Table";
import { Tag } from "@/components/ds/Tag";
import { APP_NAME } from "@/lib/brand";
import { BrowserKicker, CopyLink } from "./BrowserNote";

// =============================================================================
// "Use Chrome or Edge" (design: X-Browser). Where the live board and the mic
// check send a browser they don't run in, and any phone or tablet. Everything
// else on the site works here, so the page says so and offers the way back.
//
// Safari is not listed as working: whether Deepgram audio capture works there
// has not been tested yet (docs/BUILD_PROGRESS.md).
// =============================================================================

export const metadata: Metadata = { title: "Use Chrome or Edge" };

type Works = "yes" | "no" | "view" | "testing";

const ROWS: ReadonlyArray<{ browser: string; prep: Works; live: Works }> = [
  { browser: "Chrome", prep: "yes", live: "yes" },
  { browser: "Edge", prep: "yes", live: "yes" },
  { browser: "Safari", prep: "yes", live: "testing" },
  { browser: "Firefox", prep: "yes", live: "no" },
  { browser: "Phone or tablet", prep: "view", live: "no" },
];

function WorksTag({ works }: { works: Works }) {
  if (works === "yes") return <Tag tone="ok">YES</Tag>;
  if (works === "no") return <Tag tone="stamp">NO</Tag>;
  if (works === "view") return <Tag tone="muted">VIEW ONLY</Tag>;
  return <Tag tone="warn">[PLACEHOLDER: TESTING]</Tag>;
}

export default function UseChromePage() {
  return (
    <div className="sb flex min-h-screen flex-col bg-sb-paper">
      <header className="flex min-h-16 flex-none items-center border-b-[3px] border-sb-ink px-[clamp(16px,4vw,48px)]">
        <Link href="/" className="inline-flex min-h-11 items-center font-sb-cond text-2xl font-bold tracking-[.01em] text-sb-ink no-underline">
          {APP_NAME.toUpperCase()}
        </Link>
      </header>
      <main className="mx-auto flex w-full max-w-[1120px] flex-1 flex-wrap gap-12 px-[clamp(16px,4vw,48px)] py-12">
        <section className="min-w-0 flex-[1_1_480px]">
          <BrowserKicker />
          <h1 className="mt-2 mb-0 font-sb-cond text-[44px] leading-[1.02] font-bold">Open {APP_NAME} in Chrome or Edge.</h1>
          <p className="mt-4 mb-0 text-[19px] text-sb-ink-2">
            The live board listens to your mic and turns names into boxes. Right now that only works reliably in Chrome and Edge on a laptop. Both are
            free, and your account works the same in either.
          </p>
          <div className="mt-7 flex flex-wrap items-center gap-3">
            <a href="https://www.google.com/chrome/" className={buttonClass("primary")}>
              Get Chrome
            </a>
            <a href="https://www.microsoft.com/edge" className={buttonClass("ink")}>
              Get Edge
            </a>
            <CopyLink />
          </div>
          <p className="mt-8 mb-0 text-base text-sb-ink-2">
            You can still upload teams and review storylines here.{" "}
            <Link href="/teams" className="font-semibold text-sb-ink underline hover:text-sb-stamp">
              Continue to my teams
            </Link>
          </p>
        </section>
        <aside className="min-w-0 flex-[1_1_400px] self-start">
          <Box shadow>
            <Band>
              <span>WHAT WORKS WHERE</span>
            </Band>
            <Table caption="What works in each browser">
              <thead>
                <tr>
                  <Th>BROWSER</Th>
                  <Th>TEAMS, GAMES AND PREP</Th>
                  <Th>LIVE BOARD</Th>
                </tr>
              </thead>
              <tbody>
                {ROWS.map((row) => (
                  <tr key={row.browser}>
                    <Td className="font-semibold">{row.browser}</Td>
                    <Td>
                      <WorksTag works={row.prep} />
                    </Td>
                    <Td>
                      <WorksTag works={row.live} />
                    </Td>
                  </tr>
                ))}
              </tbody>
            </Table>
          </Box>
        </aside>
      </main>
    </div>
  );
}
