"use client";

import { useUploadTerms } from "@/components/auth/UploadTerms";

/**
 * The upload consent (audit M5), in the new look: asked once per account,
 * before its first upload, and recorded on the account. Read stays off until
 * it is ticked.
 */
export function UploadConsentBox() {
  const terms = useUploadTerms();
  if (terms.accepted) return null;
  return (
    <label className="flex min-h-11 cursor-pointer items-start gap-2.5 border-2 border-sb-ink bg-white px-3.5 py-3 text-[15px] leading-[1.45]">
      <input
        type="checkbox"
        className="mt-0.5 h-5 w-5 shrink-0 accent-sb-ink"
        onChange={(event) => {
          if (event.target.checked) void terms.accept();
        }}
      />
      <span>
        I have the right to use this roster, stats sheet or schedule for my broadcast, and I agree to the{" "}
        <a href="/terms" target="_blank" rel="noopener" className="font-semibold text-sb-ink underline">
          Terms
        </a>
        .
      </span>
    </label>
  );
}
