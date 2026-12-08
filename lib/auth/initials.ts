/** Up to two initials for the profile button: from the name, else the email's first letter. */
export function initialsFor(name: string | null | undefined, email: string): string {
  const words = (name ?? "").trim().split(/\s+/).filter(Boolean);
  if (words.length >= 2) return `${words[0][0]}${words[words.length - 1][0]}`.toUpperCase();
  if (words.length === 1) return words[0][0].toUpperCase();
  return (email.trim()[0] ?? "?").toUpperCase();
}
