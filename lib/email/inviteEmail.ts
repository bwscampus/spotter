import { APP_NAME } from "@/lib/brand";
import { gameName, timeOf, type EmailGame } from "./gameEmails";
import { gameDayEmail, type FooterLine } from "./layout";

// =============================================================================
// The booth-partner invite (SPEC, Booth Partner Invite; Jed, Dec 6): the host
// types an address on the Invite page, sees this exact email, and StatCast
// sends it. Never from the host's contacts. The host is named by their profile
// name, never their email; with no name, "Your booth partner". One button,
// the link the Invite page shows. Plain functions: the words are tested and
// drawn in the styleguide without sending anything.
// =============================================================================

export interface InviteWords {
  /** The host's profile name, or null when they haven't given one. */
  host: string | null;
  game: Pick<EmailGame, "home" | "away" | "neutral" | "startsAt" | "timeZone">;
}

/** "Dana Reyes", or "Your booth partner" when the host has no name. */
export const hostName = (host: string | null) => host?.trim() || "Your booth partner";

/** "Friday, December 11, 7:00 PM", in the game's own time zone. */
export function inviteWhen(game: Pick<InviteWords["game"], "startsAt" | "timeZone">): string {
  const day = game.startsAt.toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric", timeZone: game.timeZone });
  return `${day}, ${timeOf(game)}`;
}

/** The one line the Join page and the email open with. */
export function inviteLine({ host, game }: InviteWords): string {
  return `${hostName(host)} invited you to call ${gameName(game)}, ${inviteWhen(game)}, with your own mic.`;
}

export function inviteEmail(words: InviteWords, joinUrl: string, replies: boolean) {
  const footer: FooterLine[] = [];
  if (replies) footer.push({ text: "Questions? Reply to this email." });
  footer.push({ text: `${hostName(words.host)} asked ${APP_NAME} to send you this. If you weren't expecting it, you can ignore it.` });
  return gameDayEmail({
    subject: `${hostName(words.host)} invited you to call ${gameName(words.game)}`,
    preview: `${inviteWhen(words.game)}, with your own mic. Free.`,
    blocks: [
      { kind: "text", text: inviteLine(words) },
      {
        kind: "text",
        text: `${APP_NAME} is a spotting board that listens: say a player's name and their tile opens. You get your own board, and a name either of you says opens on both. It's free.`,
      },
      { kind: "text", text: "Open the link on your laptop, in Chrome or Edge.", quiet: true },
    ],
    button: { text: "Join the game", url: joinUrl },
    footer,
  });
}
