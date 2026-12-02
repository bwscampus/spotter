import { APP_NAME } from "@/lib/brand";

// The one look every StatCast email shares: the name, a short paragraph, one
// azure button, and a quiet closing line. Inline styles only, because email
// apps ignore stylesheets. Colours are the design system's light mode
// (lib/design/tokens.ts).

const INK = "#0e1116";
const SLATE = "#323a46";
const AZURE = "#0763a6";
const PAGE = "#f5f7fa";

export function escapeHtml(text: string): string {
  return text.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
}

export type OneButtonEmail = { subject: string; intro: string; button: string; url: string; closing: string };

/** The email as plain text and HTML, with one button. */
export function oneButtonEmail({ subject, intro, button, url, closing }: OneButtonEmail): { subject: string; text: string; html: string } {
  const text = [intro, "", `${button}: ${url}`, "", closing].join("\n");
  const font = "font-family:'Albert Sans',Helvetica,Arial,sans-serif;";
  const html = `<!doctype html>
<html lang="en">
<body style="margin:0;padding:0;background:${PAGE};">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${PAGE};">
<tr><td align="center" style="padding:48px 24px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:480px;">
<tr><td style="${font}font-size:24px;font-weight:500;color:${INK};padding-bottom:32px;">${APP_NAME}</td></tr>
<tr><td style="${font}font-size:18px;line-height:1.6;color:${INK};padding-bottom:32px;">${escapeHtml(intro)}</td></tr>
<tr><td style="padding-bottom:32px;">
<a href="${escapeHtml(url)}" style="${font}display:inline-block;background:${AZURE};color:#ffffff;font-size:18px;font-weight:500;text-decoration:none;padding:14px 28px;border-radius:9999px;">${escapeHtml(button)}</a>
</td></tr>
<tr><td style="${font}font-size:18px;line-height:1.6;color:${SLATE};">${escapeHtml(closing)}</td></tr>
</table>
</td></tr>
</table>
</body>
</html>`;
  return { subject, text, html };
}
