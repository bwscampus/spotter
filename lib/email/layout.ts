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

// -----------------------------------------------------------------------------
// The game-day, recap, tip and season emails (Jed, Dec 6; SPEC, Emails): the
// same look, with room for a short list, and a footer that says why the email
// came and turns that kind off in one click.
// -----------------------------------------------------------------------------

const RULE = "#d7dde6";

/** One line of a list: a name, a quiet note after it, and a number or a time at the right. */
export type EmailRow = { main: string; note?: string; end?: string };

export type EmailBlock =
  | { kind: "text"; text: string; quiet?: boolean }
  | { kind: "heading"; text: string }
  | { kind: "rows"; rows: EmailRow[] }
  | { kind: "link"; text: string; url: string };

/** A footer line, with an optional link at its end. */
export type FooterLine = { text: string; link?: { text: string; url: string } };

export type GameDayEmail = {
  subject: string;
  /** The line inbox lists show after the subject. */
  preview: string;
  blocks: EmailBlock[];
  button: { text: string; url: string };
  footer: FooterLine[];
};

function rowsHtml(rows: EmailRow[], font: string): string {
  return rows
    .map(
      (row) => `<tr>
<td style="${font}font-size:18px;line-height:1.5;color:${INK};padding:10px 0;border-bottom:1px solid ${RULE};">${escapeHtml(row.main)}${
        row.note ? ` <span style="color:${SLATE};">${escapeHtml(row.note)}</span>` : ""
      }</td>
<td align="right" style="${font}font-size:18px;line-height:1.5;color:${SLATE};padding:10px 0 10px 16px;border-bottom:1px solid ${RULE};white-space:nowrap;">${escapeHtml(row.end ?? "")}</td>
</tr>`,
    )
    .join("\n");
}

function blockHtml(block: EmailBlock, font: string): string {
  switch (block.kind) {
    case "text":
      return `<tr><td style="${font}font-size:18px;line-height:1.6;color:${block.quiet ? SLATE : INK};padding-bottom:20px;">${escapeHtml(block.text)}</td></tr>`;
    case "heading":
      return `<tr><td style="${font}font-size:22px;font-weight:400;line-height:1.4;color:${INK};padding:12px 0 4px;">${escapeHtml(block.text)}</td></tr>`;
    case "rows":
      return `<tr><td style="padding-bottom:20px;"><table role="presentation" width="100%" cellpadding="0" cellspacing="0">
${rowsHtml(block.rows, font)}
</table></td></tr>`;
    case "link":
      return `<tr><td style="${font}font-size:18px;line-height:1.6;padding-bottom:20px;"><a href="${escapeHtml(block.url)}" style="color:${AZURE};">${escapeHtml(block.text)}</a></td></tr>`;
  }
}

function blockText(block: EmailBlock): string {
  switch (block.kind) {
    case "text":
      return block.text;
    case "heading":
      return `\n${block.text}`;
    case "rows":
      return block.rows.map((row) => `- ${[row.main, row.note].filter(Boolean).join(", ")}${row.end ? `: ${row.end}` : ""}`).join("\n");
    case "link":
      return `${block.text}: ${block.url}`;
  }
}

/** A game-day, recap, tip or season email as plain text and HTML. */
export function gameDayEmail({ subject, preview, blocks, button, footer }: GameDayEmail): { subject: string; text: string; html: string } {
  const font = "font-family:'Albert Sans',Helvetica,Arial,sans-serif;";
  const footerText = footer.map((line) => (line.link ? `${line.text} ${line.link.text}: ${line.link.url}` : line.text));
  const text = [...blocks.map(blockText), "", `${button.text}: ${button.url}`, "", "--", ...footerText].join("\n");
  const footerHtml = footer
    .map(
      (line) =>
        `<tr><td style="${font}font-size:18px;line-height:1.6;color:${SLATE};padding-bottom:8px;">${escapeHtml(line.text)}${
          line.link ? ` <a href="${escapeHtml(line.link.url)}" style="color:${SLATE};text-decoration:underline;">${escapeHtml(line.link.text)}</a>` : ""
        }</td></tr>`,
    )
    .join("\n");
  const html = `<!doctype html>
<html lang="en">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${escapeHtml(subject)}</title></head>
<body style="margin:0;padding:0;background:${PAGE};">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;">${escapeHtml(preview)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${PAGE};">
<tr><td align="center" style="padding:48px 24px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;">
<tr><td style="${font}font-size:24px;font-weight:500;color:${INK};padding-bottom:32px;">${APP_NAME}</td></tr>
${blocks.map((block) => blockHtml(block, font)).join("\n")}
<tr><td style="padding:12px 0 40px;">
<a href="${escapeHtml(button.url)}" style="${font}display:inline-block;background:${AZURE};color:#ffffff;font-size:18px;font-weight:500;text-decoration:none;padding:14px 28px;border-radius:9999px;">${escapeHtml(button.text)}</a>
</td></tr>
<tr><td style="border-top:1px solid ${RULE};padding-top:20px;"><table role="presentation" width="100%" cellpadding="0" cellspacing="0">
${footerHtml}
</table></td></tr>
</table>
</td></tr>
</table>
</body>
</html>`;
  return { subject, text, html };
}
