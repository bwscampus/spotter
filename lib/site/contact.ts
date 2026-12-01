import { APP_NAME } from "@/lib/brand";

// =============================================================================
// The contact form (design: W-Contact): what it asks, what counts as filled
// in, and the one email it sends. Shared by the form in the browser and the
// route on the server, so both check the same way.
//
// The message goes to us as an email and is stored nowhere else. No copy goes
// to the visitor: an address typed into a public form may not be theirs.
// =============================================================================

export const CONTACT_TOPICS = [
  { id: "help", label: "Help with a game" },
  { id: "bug", label: "Something broke" },
  { id: "idea", label: "Idea or request" },
  { id: "other", label: "Something else" },
] as const;

export type ContactTopic = (typeof CONTACT_TOPICS)[number]["id"];

export const CONTACT_LIMITS = { name: 80, email: 254, message: 4000 };

export interface ContactMessage {
  topic: ContactTopic;
  name: string;
  email: string;
  message: string;
}

export type ContactField = "email" | "message";

/** What to say under a field that isn't right. Each says what to do. */
export const CONTACT_ERRORS: Record<ContactField, string> = {
  email: "Add an email so I can write back.",
  message: "Write a message before sending.",
};

// One @, something either side, a dot in the domain. The server's own check (lib/server/password.ts) is the stricter one.
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const isTopic = (value: unknown): value is ContactTopic => CONTACT_TOPICS.some((topic) => topic.id === value);

/** Reads a form or a request body. Gives the cleaned message, or which fields to fix. */
export function readContact(body: unknown): { ok: true; message: ContactMessage } | { ok: false; fields: ContactField[] } {
  const raw = (body ?? {}) as Record<string, unknown>;
  const text = (value: unknown) => (typeof value === "string" ? value.trim() : "");
  const email = text(raw.email).toLowerCase();
  const message = text(raw.message);
  const fields: ContactField[] = [];
  if (email.length > CONTACT_LIMITS.email || !EMAIL.test(email)) fields.push("email");
  if (message.length === 0 || message.length > CONTACT_LIMITS.message) fields.push("message");
  if (fields.length > 0) return { ok: false, fields };
  return { ok: true, message: { topic: isTopic(raw.topic) ? raw.topic : "other", name: text(raw.name).slice(0, CONTACT_LIMITS.name), email, message } };
}

/** Every character a visitor typed is escaped before it goes into the email's HTML. */
export function escapeHtml(text: string): string {
  return text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
}

/** A header can't hold a line break: a name with one would let a visitor add headers of their own. */
const oneLine = (text: string) => text.replace(/[\r\n]+/g, " ");

/** The email we get. Replying to it answers the visitor. */
export function contactEmail(to: string, message: ContactMessage) {
  const topic = CONTACT_TOPICS.find((each) => each.id === message.topic)?.label ?? "Something else";
  const from = message.name ? `${oneLine(message.name)} <${message.email}>` : message.email;
  return {
    kind: "contact" as const,
    to,
    replyTo: message.email,
    subject: `${APP_NAME} contact: ${topic}`,
    text: `From: ${from}\nAbout: ${topic}\n\n${message.message}`,
    html: `<p><b>From:</b> ${escapeHtml(from)}<br><b>About:</b> ${escapeHtml(topic)}</p><p style="white-space:pre-wrap">${escapeHtml(message.message)}</p>`,
  };
}
