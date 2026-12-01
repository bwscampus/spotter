import { APP_NAME } from "@/lib/brand";

// The sign-in link email (Jed, Dec 1): plain, friendly words and one button.
// Inline styles only, because email apps ignore stylesheets. Colours are the
// design system's light mode (lib/design/tokens.ts).

export const SIGN_IN_LINK_MINUTES = 15;

const INK = "#0e1116";
const SLATE = "#323a46";
const AZURE = "#0763a6";
const PAGE = "#f5f7fa";

function escapeHtml(text: string): string {
  return text.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
}

export function signInEmail(url: string): { subject: string; text: string; html: string } {
  const subject = `Your ${APP_NAME} sign-in link`;
  const intro = `Here's your link to sign in to ${APP_NAME}.`;
  const lasts = `It works once, for the next ${SIGN_IN_LINK_MINUTES} minutes.`;
  const ignore = "If you didn't ask for it, you can ignore this email.";
  const button = `Sign in to ${APP_NAME}`;

  const text = [intro, "", `${button}: ${url}`, "", lasts, ignore].join("\n");

  const href = escapeHtml(url);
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
<a href="${href}" style="${font}display:inline-block;background:${AZURE};color:#ffffff;font-size:18px;font-weight:500;text-decoration:none;padding:14px 28px;border-radius:9999px;">${escapeHtml(button)}</a>
</td></tr>
<tr><td style="${font}font-size:18px;line-height:1.6;color:${SLATE};">${escapeHtml(lasts)} ${escapeHtml(ignore)}</td></tr>
</table>
</td></tr>
</table>
</body>
</html>`;

  return { subject, text, html };
}
