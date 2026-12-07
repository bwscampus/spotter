// The numbers above /admin/codes and the checks on its two editable cells (Jed, Dec 7).

export type CodesRow = { code: string; venue: string | null; droppedOn: string | null; redeemedAt: string | null; email: string | null };

/**
 * Cards dropped (codes with a Date dropped: only those can be used), sign-ups (codes used), and the
 * rate between them as a whole percent, or null while nothing is dropped.
 */
export function codeStats(rows: readonly CodesRow[]): { dropped: number; signUps: number; rate: number | null } {
  const dropped = rows.filter((row) => row.droppedOn).length;
  const signUps = rows.filter((row) => row.redeemedAt).length;
  return { dropped, signUps, rate: dropped === 0 ? null : Math.round((signUps / dropped) * 100) };
}

/** A venue as saved: trimmed, empty means none, at most 200 characters. null when it isn't acceptable. */
export function cleanVenue(value: unknown): string | null | undefined {
  if (typeof value !== "string") return undefined;
  const text = value.trim();
  if (text.length > 200) return undefined;
  return text === "" ? null : text;
}

/** A Date dropped as saved: a real calendar day as YYYY-MM-DD, or "" for none (null). undefined when it isn't acceptable. */
export function cleanDropDate(value: unknown): string | null | undefined {
  if (typeof value !== "string") return undefined;
  if (value === "") return null;
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return undefined;
  const [y, m, d] = [Number(match[1]), Number(match[2]), Number(match[3])];
  const date = new Date(Date.UTC(y, m - 1, d));
  if (date.getUTCFullYear() !== y || date.getUTCMonth() !== m - 1 || date.getUTCDate() !== d) return undefined;
  return value;
}
