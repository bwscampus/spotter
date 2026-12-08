import { dayBeforeEmail, preGameEmail, recapEmail, type EmailGame, type EmailKind, type EmailLinks, type RecapEntry } from "@/lib/email/gameEmails";
import { seasonStartEmail, tipEmail } from "@/lib/email/offSeason";
import { dueGameEmails, dueOffSeason, duePartnerEmails, type DueGameEmail, type PartnerGame } from "@/lib/email/schedule";
import { partnerBoardHref } from "@/lib/startGame";
import { sendGameDayEmail, type GameDayKind } from "./email";
import { claimSend, finishSend, gamesAround, partnersAround, tipsAccounts, type JobGame, type JobOwner } from "./repo/emails";
import { record } from "./repo/events";
import { getRecap } from "./repo/recap";
import { oneClickUrl, unsubscribeToken, unsubscribeUrl } from "./unsubscribe";

// =============================================================================
// The game-day email job (Jed, Dec 6). Railway's "game-emails" cron service
// asks for it every 10 minutes (POST /api/cron/emails); it sends whatever is
// due by lib/email/schedule.ts and nothing else. Each email is claimed in
// email_sends before it goes, so runs that overlap or repeat never send one
// twice, and Resend's idempotency key covers a crash between send and record.
//
// Logs and the result carry counts only (TECH_RULES 4).
// =============================================================================

/** TUNING: Resend takes 2 requests a second by default; this keeps under it. */
const SEND_GAP_MS = 600;
/** TUNING: the most emails one run sends; the rest go in the next run, 10 minutes later. */
const MAX_PER_RUN = 120;

export interface JobResult {
  /** Emails due this run. */
  due: number;
  sent: number;
  failed: number;
  /** Already sent, or another run has it. */
  skipped: number;
  /** Tips and season emails held back: MAILING_ADDRESS isn't set. */
  held: number;
  /** Left for the next run (MAX_PER_RUN). */
  deferred: number;
}

interface Settings {
  appUrl: string;
  secret: string;
  replies: boolean;
  mailingAddress: string | null;
}

function settings(env: Record<string, string | undefined>): Settings {
  const appUrl = env.APP_URL?.trim();
  const secret = env.BETTER_AUTH_SECRET?.trim();
  if (!appUrl || !secret) throw new Error("APP_URL and BETTER_AUTH_SECRET must be set.");
  return { appUrl, secret, replies: Boolean(env.EMAIL_REPLY_TO?.trim()), mailingAddress: env.MAILING_ADDRESS?.trim() || null };
}

const SWITCH: Record<GameDayKind, EmailKind> = { day_before: "reminders", pre_game: "reminders", recap: "recaps", tip: "tips", season: "tips" };

function linksFor(ownerId: string, kind: GameDayKind, s: Settings): EmailLinks & { oneClick: string } {
  const token = unsubscribeToken(ownerId, SWITCH[kind], s.secret);
  return { appUrl: s.appUrl, replies: s.replies, unsubscribe: unsubscribeUrl(s.appUrl, token), oneClick: oneClickUrl(s.appUrl, token) };
}

interface Outgoing {
  ownerId: string;
  to: string;
  kind: GameDayKind;
  key: string;
  /** Builds the email once it's claimed; null when there's nothing to say (no recap could be read). */
  build: (links: EmailLinks) => Promise<{ subject: string; html: string; text: string } | null>;
}

async function recapEntries(due: DueGameEmail): Promise<RecapEntry[]> {
  const entries: RecapEntry[] = [];
  for (const game of due.games as JobGame[]) {
    const recap = await getRecap(due.ownerId, game.id);
    if (recap) entries.push({ game, view: recap.view });
  }
  return entries;
}

function gameEmail(due: DueGameEmail, owner: JobOwner): Outgoing {
  const games = due.games as JobGame[];
  return {
    ownerId: due.ownerId,
    to: owner.email,
    kind: due.kind,
    key: due.key,
    build: async (links) => {
      if (due.kind === "day_before") return dayBeforeEmail(games, links);
      if (due.kind === "pre_game") return preGameEmail(games, links);
      const entries = await recapEntries(due);
      return entries.length > 0 ? recapEmail(entries, links) : null;
    },
  };
}

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** Sends every email due at `now`. */
export async function runEmailJob(now = new Date(), env: Record<string, string | undefined> = process.env): Promise<JobResult> {
  const s = settings(env);
  const result: JobResult = { due: 0, sent: 0, failed: 0, skipped: 0, held: 0, deferred: 0 };

  const outgoing: Outgoing[] = [];
  const { games, owners } = await gamesAround(now);
  for (const due of dueGameEmails(games, owners, now)) {
    const owner = owners.get(due.ownerId);
    if (owner) outgoing.push(gameEmail(due, owner));
  }

  // Booth partners: the 90-minute email for the host's game, linking to their own board (Jed, Dec 6).
  const partners = await partnersAround(now);
  for (const due of duePartnerEmails(partners.games, now)) {
    const to = partners.emails.get(due.partnerId);
    if (!to) continue;
    const games = due.games as (PartnerGame & EmailGame)[];
    outgoing.push({ ownerId: due.partnerId, to, kind: "pre_game", key: due.key, build: async (links) => preGameEmail(games, links, partnerBoardHref) });
  }

  for (const account of await tipsAccounts(now)) {
    const due = dueOffSeason(account, now);
    if (!due) continue;
    // CAN-SPAM: marketing email carries a postal address. Without one, it waits.
    if (!s.mailingAddress) {
      result.held += 1;
      continue;
    }
    const address = s.mailingAddress;
    outgoing.push({
      ownerId: account.id,
      to: account.email,
      kind: due.kind,
      key: due.key,
      build: async (links) => (due.kind === "tip" ? tipEmail(due.index, links, address) : seasonStartEmail(due.season, links, address)),
    });
  }

  result.due = outgoing.length;
  let attempted = 0;
  for (const email of outgoing) {
    if (attempted >= MAX_PER_RUN) {
      result.deferred += 1;
      continue;
    }
    if (!(await claimSend(email.ownerId, email.kind, email.key))) {
      result.skipped += 1;
      continue;
    }
    attempted += 1;
    let sent = false;
    try {
      const links = linksFor(email.ownerId, email.kind, s);
      const built = await email.build(links);
      if (built) {
        // Only real sends count against Resend's limit; a laptop's outbox needs no gap.
        if (attempted > 1 && env.RESEND_API_KEY?.trim()) await wait(SEND_GAP_MS);
        sent = await sendGameDayEmail({
          kind: email.kind,
          to: email.to,
          email: built,
          unsubscribe: { page: links.unsubscribe, oneClick: links.oneClick },
          idempotencyKey: `${email.kind}/${email.ownerId}/${email.key}`,
        });
      }
    } catch (error) {
      console.error(`[StatCast] ${email.kind} email failed (${error instanceof Error ? error.name : "error"}).`);
    }
    await finishSend(email.ownerId, email.kind, email.key, sent);
    if (sent) await record(email.ownerId, "reminder_email_sent", { kind: email.kind });
    result[sent ? "sent" : "failed"] += 1;
  }

  console.info(
    `[StatCast] email job: ${result.due} due, ${result.sent} sent, ${result.failed} failed, ${result.skipped} skipped, ${result.held} held, ${result.deferred} deferred.`,
  );
  return result;
}
