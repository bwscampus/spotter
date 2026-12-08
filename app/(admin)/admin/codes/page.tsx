import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { CodesAdmin } from "@/components/founding/CodesAdmin";
import { isCodesAdmin } from "@/lib/server/adminEmails";
import { getViewer } from "@/lib/server/auth";
import { listCodes } from "@/lib/server/repo/promo";
import { saveCell } from "./actions";

export const metadata: Metadata = { title: "Card codes", robots: { index: false, follow: false } };

async function CodesForViewer() {
  await connection();
  const viewer = await getViewer();
  // proxy.ts already answers anyone else with a 404; this is the second lock.
  if (!isCodesAdmin(viewer.user)) notFound();
  const rows = (await listCodes()).map((row) => ({
    ...row,
    droppedOn: row.droppedOn,
    redeemedAt: row.redeemedAt ? new Date(row.redeemedAt).toISOString() : null,
  }));
  return <CodesAdmin rows={rows} save={saveCell} />;
}

/** /admin/codes (Jed, Dec 7): which card went where, and who signed up with it. */
export default function AdminCodesPage() {
  return (
    <Suspense fallback={null}>
      <CodesForViewer />
    </Suspense>
  );
}
