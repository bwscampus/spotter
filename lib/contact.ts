import { APP_NAME } from "@/lib/brand";
import { cleanEmail, looksLikeEmail } from "@/lib/email/address";

// =============================================================================
// The Contact form (Claude's call, Dec 6; Jed delegated): what it asks, what
// counts as filled in, and the one email it sends to StatCast's inbox. Shared
// by the form and its route, so both check the same way.
//
// The message goes to the inbox as an email and is kept nowhere else: no table,
// no log. No copy goes to the sender: an address typed into a public form may
// not be theirs.
// =============================================================================

export const CONTACT_TOPICS = [
  { id: "help", label: "Help with a game" },
  { id: "bug", label: "Something broke" },
  { id: "idea", label: "An idea" },
  { id: "privacy", label: "Privacy or a player's name" },
  { id: "other", label: "Something else" },
] as const;

export type ContactTopic = (typeof CONTACT_TOPICS)[number]["id"];
export const CONTACT_LIMITS = { name: 80, email: 254, message: 4000 } as const;
export type ContactField = "email" | "message";

export interface ContactMessage {
  topic: ContactTopic;
  name: string;
  email: string;
  message: string;
}

/** What to say under an address that isn't one. */
export const EMAIL_ERROR = "Add your email, like name@example.com, so we can write back.";

/** What to say under a message that can't go, and undefined for one that can. A long one is never cut: the sender picks what goes. */
export function messageError(message: string): string | undefined {
  const over = message.trim().length - CONTACT_LIMITS.message;
  if (over > 0) return `That's ${over} ${over === 1 ? "character" : "characters"} too long to send here. Shorten it, or email it to us.`;
  return message.trim() ? undefined : "Write a message first.";
}

const isTopic = (value: unknown): value is ContactTopic => CONTACT_TOPICS.some((topic) => topic.id === value);

/** Reads the form or the request body: the cleaned message, or which fields to fix. */
export function readContact(body: unknown): { ok: true; message: ContactMessage } | { ok: false; fields: ContactField[] } {
  const raw = (body ?? {}) as Record<string, unknown>;
  const text = (value: unknown) => (typeof value === "string" ? value.trim() : "");
  const email = cleanEmail(text(raw.email)).toLowerCase();
  const message = text(raw.message);
  const fields: ContactField[] = [];
  if (!looksLikeEmail(email)) fields.push("email");
  if (message.length === 0 || message.length > CONTACT_LIMITS.message) fields.push("message");
  if (fields.length > 0) return { ok: false, fields };
  return { ok: true, message: { topic: isTopic(raw.topic) ? raw.topic : "other", name: text(raw.name).slice(0, CONTACT_LIMITS.name), email, message } };
}

export function escapeHtml(text: string): string {
  return text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
}

/** A header can't hold a line break, or a sender could add headers of their own. */
const oneLine = (text: string) => text.replace(/[\r\n]+/g, " ");

/** The email the inbox gets. Replying to it answers the sender. */
export function contactEmail(message: ContactMessage): { subject: string; text: string; html: string; replyTo: string } {
  const topic = CONTACT_TOPICS.find((each) => each.id === message.topic)?.label ?? "Something else";
  const from = message.name ? `${oneLine(message.name)} <${message.email}>` : message.email;
  return {
    replyTo: message.email,
    subject: `${APP_NAME} contact: ${topic}`,
    text: `From: ${from}\nAbout: ${topic}\n\n${message.message}`,
    html: `<p><b>From:</b> ${escapeHtml(from)}<br><b>About:</b> ${escapeHtml(topic)}</p><p style="white-space:pre-wrap">${escapeHtml(message.message)}</p>`,
  };
}
