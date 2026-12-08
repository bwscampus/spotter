"use client";

import { CodePanel } from "@/components/founding/CodePanel";
import { CodesAdmin } from "@/components/founding/CodesAdmin";
import { FoundingNotice } from "@/components/founding/FoundingNotice";
import { TopBar } from "@/components/ds/Chrome";
import { ProfileButton } from "@/components/ds/ProfileButton";
import { NavTabs } from "@/components/ds/Tabs";
import { PageFrame } from "@/components/shell/PageFrame";
import type { CodesRow } from "@/lib/codesAdmin";
import type { CodeProblem } from "@/lib/founding";
import { sampleTabs } from "../sample";

// Nothing is read, saved or redeemed. The field answers with whatever ?state= says.
const wait = (ms: number) => new Promise((done) => setTimeout(done, ms));

const ROWS: CodesRow[] = [
  { code: "SC-1222", venue: "Ashford Glen High, press box", droppedOn: "2026-12-04", redeemedAt: "2026-12-06T02:10:00Z", email: "dana.reyes@example.com" },
  { code: "SC-2013", venue: "Kettle Creek Rec Center", droppedOn: "2026-12-05", redeemedAt: null, email: null },
  { code: "SC-2095", venue: "Riverbend Stadium, booth 2", droppedOn: "2026-12-05", redeemedAt: "2026-12-07T15:42:00Z", email: "marcus.lee@example.com" },
  { code: "SC-2255", venue: null, droppedOn: null, redeemedAt: null, email: null },
  { code: "SC-2303", venue: "Ashford Glen High, press box", droppedOn: "2026-12-04", redeemedAt: null, email: null },
  { code: "SC-2774", venue: null, droppedOn: null, redeemedAt: null, email: null },
  { code: "SC-3037", venue: "Lakeside Gym", droppedOn: "2026-12-06", redeemedAt: null, email: null },
  { code: "SC-3564", venue: null, droppedOn: null, redeemedAt: null, email: null },
];

const PROBLEMS: Record<string, CodeProblem> = { unknown: "unknown", used: "used", limit: "limit" };

export function FoundingDemo({ state }: { state: string | null }) {
  const asked = state ?? "code";
  const signedIn = asked === "home" || asked === "admin" || asked === "admin-empty";
  const header = signedIn ? (
    <TopBar tabs={<NavTabs items={sampleTabs} current={asked === "home" ? "Home" : "Games"} label="Main" />} actions={<ProfileButton initials="JS" />} />
  ) : undefined;
  return (
    <PageFrame header={header}>
      {asked === "admin" || asked === "admin-empty" ? (
        <CodesAdmin
          rows={asked === "admin" ? ROWS : ROWS.map((r) => ({ ...r, droppedOn: null, redeemedAt: null, email: null }))}
          save={async () => {
            await wait(250);
            return { ok: true };
          }}
        />
      ) : asked === "home" ? (
        <main className="mx-auto w-full max-w-[1040px] flex-1 px-gutter pt-block pb-block">
          <FoundingNotice always />
          <p className="text-lead text-slate">The rest of Home sits below, as it does today.</p>
        </main>
      ) : (
        <CodePanel
          key={asked}
          confirmed={asked === "confirmed"}
          initialCode={PROBLEMS[asked] ? "sc 2774" : ""}
          continueTo="/dev/styleguide/home"
          go={() => {}}
          submit={async () => {
            await wait(400);
            const problem = PROBLEMS[asked];
            return problem ? { ok: false, problem } : { ok: true, used: true, goTo: "/dev/styleguide/home" };
          }}
        />
      )}
    </PageFrame>
  );
}
