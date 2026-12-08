import type { SessionUser } from "./session";

// Who may open /admin/codes (Jed, Dec 7): accounts whose address is in ADMIN_EMAILS, a comma-separated
// list set in Railway's variables, never in the repo. The account must have proved the address (a Google
// sign-in or an opened emailed link), so nobody gets in by typing someone else's address.

/** The addresses in ADMIN_EMAILS, lowercased. Empty when it isn't set: then nobody is an admin. */
export function adminEmails(env: Record<string, string | undefined> = process.env): string[] {
  return (env.ADMIN_EMAILS ?? "")
    .split(",")
    .map((address) => address.trim().toLowerCase())
    .filter(Boolean);
}

export function isCodesAdmin(
  user: Pick<SessionUser, "email" | "emailVerified"> | null | undefined,
  env: Record<string, string | undefined> = process.env,
): boolean {
  if (!user || !user.emailVerified) return false;
  return adminEmails(env).includes(user.email.trim().toLowerCase());
}
