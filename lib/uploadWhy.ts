import type { FileResult, RefusedFormat } from "./upload/types";

// =============================================================================
// Why a file couldn't be used, in plain words: what it is, then what to do
// next (Jed, Dec 30: an announcer an hour from tip-off got "We couldn't find a
// roster in that file" and nothing else). Every place that takes a file says
// it with these. A file's name is only ever known to the person's own browser,
// which is where these run: it never goes to the server (TECH_RULES 3).
// =============================================================================

/** What the page is after: a new team needs its players; a team's own page takes a roster, stats or a schedule. */
export type Wanted = "roster" | "team";

const FORMATS: Record<RefusedFormat, string> = {
  xls: "That's an old Excel file. Open it, choose Save As, pick Excel Workbook (.xlsx), and drop the new one here.",
  powerpoint: "That's a PowerPoint file. Save it as a PDF and drop the PDF here.",
  opendocument: "That's a file from OpenOffice or LibreOffice. Save it as a PDF and drop the PDF here.",
  apple: "That's a Pages, Numbers or Keynote file. Choose File, then Export To, then PDF, and drop the PDF here.",
  zip: "That's a zip folder. Open it and drop the files that are inside.",
  bmp: "That's a BMP picture. Save it as a JPG or PNG and drop that here.",
  email: "That's a saved email. Open it, save the file attached to it, and drop that file here.",
  link: "That's only a link to a file, not the file itself. Open it, download the file as a PDF, and drop the PDF here.",
  media: "That's a video or sound file. Drop a PDF, a photo, a spreadsheet or a Word file instead.",
};

export const READING_DOWN = "Reading files isn't working right now. Try again in a moment.";

/** Pasted or dragged words that are only a web address. */
export const isOnlyLink = (text: string) => /^(https?:\/\/|www\.)\S+$/i.test(text.trim());
export const ONLY_A_LINK =
  "That's a link, and StatCast can't open links. Open it yourself, then drop the file it leads to, or copy the roster off the page and paste it here.";

/** Nothing came back from the server. */
export const OFFLINE = "You're not connected to the internet. Check your wifi, then try again.";
export const notSent = () => (typeof navigator !== "undefined" && navigator.onLine === false ? OFFLINE : "That didn't come through. Try again in a moment.");

const NEXT: Record<Wanted, string> = {
  roster: "Drop the team's roster or its stats sheet: a PDF, a photo, a spreadsheet or a Word file.",
  team: "Drop this team's roster, stats or schedule.",
};

/** One file that couldn't be used: what it is, and what to do. */
export function whyNot(file: FileResult, wanted: Wanted): string {
  if (!file.ok) {
    switch (file.code) {
      case "unsupported_type":
        return file.format ? FORMATS[file.format] : "We can't read that kind of file. Try a PDF, a photo, a spreadsheet or a Word file.";
      case "locked_file":
        return "That file has a password on it, so we can't open it. Save a copy without the password, or drop a screenshot of it.";
      case "unreadable_file":
        return "That file is damaged and won't open. Download or save it again, or drop a photo or screenshot of it.";
      case "empty_file":
        return "There's nothing in that file. Open it on your computer to check, then drop the right one, or a photo of it.";
      case "file_too_large":
        return "That file is over 20 MB. Drop a smaller copy, or a photo of the page you need.";
      case "file_too_long":
      case "cut_off":
        return "That file is too long to read in one go. Drop just the pages with the players on them.";
      case "ai_timeout":
        return "That took too long to read. Try again, or drop just the pages with the players on them.";
      case "nothing_found":
        return notWhatsWanted(file.looksLike ?? null, wanted);
      default:
        return READING_DOWN;
    }
  }
  if (wanted === "roster" && file.players.length === 0) {
    if (file.stats.length > 0) return "This looks like stats, with too few players to start a team from. Drop the team's roster, and the stats can go with it.";
    if (file.schedule.length > 0)
      return "This looks like a schedule, so it doesn't have the players. Drop the team's roster or stats, and the schedule can go with it.";
  }
  return notWhatsWanted(file.looksLike, wanted);
}

function notWhatsWanted(looksLike: string | null, wanted: Wanted): string {
  if (wanted === "team") return `${looksLike ? `This looks like ${looksLike}.` : "We couldn't find a roster, stats or a schedule in that file."} ${NEXT.team}`;
  return `${looksLike ? `This looks like ${looksLike}, not a roster.` : "We couldn't find a roster in that file."} ${NEXT.roster}`;
}

/** Why none of an upload's files could be used: one line, or one a file, by name, when their troubles differ. */
export function whyNone(files: readonly FileResult[], names: readonly string[], wanted: Wanted): string {
  const reasons = files.map((file) => whyNot(file, wanted));
  if (new Set(reasons).size <= 1) return reasons[0] ?? READING_DOWN;
  return reasons.map((reason, i) => `${names[i] ?? "What you pasted"}: ${reason}`).join("\n");
}

/** The reader, not the file, was the trouble with one of them: the same files could work next time. */
export const worthAgain = (files: readonly FileResult[]) => files.some((file) => !file.ok && file.code.startsWith("ai_"));

/** One line for each file that was left out of an upload that worked. What it isn't is enough: the rest is in already. */
export const unreadNotes = (files: readonly FileResult[], names: readonly string[]): string[] =>
  files.flatMap((file, i) =>
    file.ok ? [] : [`${names[i] ?? "What you pasted"} wasn't used. ${file.looksLike ? `This looks like ${file.looksLike}.` : whyNot(file, "team")}`],
  );
