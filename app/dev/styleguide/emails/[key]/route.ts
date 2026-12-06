import { SAMPLE_EMAILS } from "../fakeEmails";

// One sample email on its own, as an email app would draw it (Jed, Dec 6: see every email rendered).
export async function GET(_request: Request, ctx: RouteContext<"/dev/styleguide/emails/[key]">) {
  const { key } = await ctx.params;
  const sample = SAMPLE_EMAILS.find((s) => s.key === key);
  if (!sample) return new Response("No such sample email.", { status: 404 });
  return new Response(sample.email.html, { headers: { "content-type": "text/html; charset=utf-8" } });
}
