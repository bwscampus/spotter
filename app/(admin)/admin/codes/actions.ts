"use server";

import { headers } from "next/headers";
import { cleanDropDate, cleanVenue } from "@/lib/codesAdmin";
import { isCodesAdmin } from "@/lib/server/adminEmails";
import { readSession } from "@/lib/server/auth";
import { saveCodeField } from "@/lib/server/repo/promo";

/** Saves one cell of /admin/codes. Admins in ADMIN_EMAILS only; anyone else gets a plain "no". */
export async function saveCell(code: string, field: "venue" | "droppedOn", value: string): Promise<{ ok: boolean }> {
  try {
    if (!isCodesAdmin(await readSession(await headers()))) return { ok: false };
    if (!/^SC-[0-9]{4}$/.test(code)) return { ok: false };
    const clean = field === "venue" ? cleanVenue(value) : cleanDropDate(value);
    if (clean === undefined) return { ok: false };
    return { ok: await saveCodeField(code, field, clean) };
  } catch {
    console.error("codes_save_failed");
    return { ok: false };
  }
}
