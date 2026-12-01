/**
 * The letters in the header's account square: "Jed Sandler" is "JS", "Jed" is
 * "J". With no name to go on it says "YOU", as the design does.
 */
export function initialsFor(name: string | null | undefined): string {
  const words = (name ?? "").trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return "YOU";
  const first = words[0][0];
  const last = words.length > 1 ? words[words.length - 1][0] : "";
  return (first + last).toUpperCase();
}
