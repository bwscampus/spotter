import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { Admin } from "@/components/admin/Admin";
import { getViewer } from "@/lib/server/auth";
import { accounts, feedback, funnel, northStar, spendToday } from "@/lib/server/repo/admin";
import { eventEnv } from "@/lib/server/repo/events";

export const metadata: Metadata = { title: "Admin", robots: { index: false, follow: false } };

async function AdminForViewer() {
  await connection();
  const viewer = await getViewer();
  // Anyone but an admin, signed in or not, sees the same not-found page as for any other address.
  if (!viewer.user?.isAdmin) notFound();
  const env = eventEnv();
  const [star, steps, spend, answers, rows] = await Promise.all([northStar(), funnel(env ?? "preview"), spendToday(), feedback(), accounts()]);
  return <Admin data={{ env, northStar: star, funnel: steps, spend, feedback: answers, accounts: rows }} />;
}

/** /admin (SPEC, Usage Analytics; Claude's call, Dec 6): for an account with is_admin, set by the database owner only. */
export default function AdminPage() {
  return (
    <Suspense fallback={null}>
      <AdminForViewer />
    </Suspense>
  );
}
