import type { EventName } from "@/lib/analytics/events";
import type { AccountRow, FeedbackRow, FunnelStep, NorthStar, SpendRow } from "@/lib/server/repo/admin";

// /admin (SPEC, Usage Analytics; Claude's call, Dec 6): the north star, the
// funnel, today's spend, the one-tap answers and every account, for the admin
// only. Plain tables on the page, no boxes; the funnel's thin bars are the one
// picture. The styleguide draws it with made-up data.

/** What each event means, in the funnel's words. */
export const EVENT_LABELS: Record<EventName, string> = {
  home_viewed: "Visited the home page",
  demo_tried: "Tried the demo",
  send_to_laptop_clicked: "Sent it to a laptop",
  signup_started: "Started sign-up",
  signup_completed: "Made an account",
  onboarding_screen_completed: "Finished a welcome screen",
  how_heard_answered: "Said how they heard",
  roster_uploaded: "Uploaded files",
  board_built: "Built a team's board",
  board_edited: "Edited a board",
  game_created: "Created a game",
  game_scheduled: "Scheduled a game",
  reminder_email_sent: "Got a game email",
  mic_prompt_result: "Answered the mic prompt",
  test_board_opened: "Opened a test board",
  game_started: "Started a game",
  tile_opened: "Opened tiles",
  tile_closed_fast: "Closed a tile fast",
  game_ended: "Ended a game",
  recap_viewed: "Saw a post-game page",
  pronunciation_fixed: "Fixed a pronunciation",
  board_printed: "Printed a board",
  partner_invited: "Invited a partner",
  partner_joined: "Joined as a partner",
  second_game_started: "Started a second game",
  partner_created_own_game: "Partner started their own game",
  join_viewed: "Opened the card-code page",
  code_entered: "Typed a card code",
  code_redeemed: "Used a card code",
};

const VISIT_EVENTS = new Set<EventName>(["home_viewed", "demo_tried", "send_to_laptop_clicked", "signup_started", "join_viewed", "code_entered"]);

const day = (iso: string | null) =>
  iso ? new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" }) : "–";
const money = (usd: number) => usd.toLocaleString("en-US", { style: "currency", currency: "USD", minimumFractionDigits: 2 });

export interface AdminData {
  env: "production" | "preview" | null;
  northStar: NorthStar;
  funnel: FunnelStep[];
  spend: SpendRow[];
  feedback: FeedbackRow[];
  accounts: AccountRow[];
}

function Heading({ id, children, note }: { id: string; children: string; note?: string }) {
  return (
    <div className="flex flex-wrap items-baseline justify-between gap-x-6">
      <h2 id={id} className="text-title font-light">
        {children}
      </h2>
      {note ? <p className="text-slate">{note}</p> : null}
    </div>
  );
}

const th = "py-2 pr-4 font-normal text-slate";
const td = "py-2 pr-4 align-top";

export function Admin({ data }: { data: AdminData }) {
  const top = Math.max(1, ...data.funnel.map((step) => step.month));
  const spent = data.spend.reduce((sum, row) => sum + row.costUsd, 0);
  return (
    <main className="mx-auto w-full max-w-[1120px] flex-1 px-gutter pt-block pb-block">
      <h1 className="text-hero font-light">Admin</h1>
      <p className="mt-1 text-slate">
        {data.env === "production" ? "Production" : data.env === "preview" ? "testrun2" : "This laptop records no events"}. Codes and counts only.
      </p>

      <section aria-labelledby="admin-north" className="mt-block">
        <Heading id="admin-north" note="Announcers whose second full game (20 minutes or more) ended">
          Called a second full game
        </Heading>
        <dl className="mt-4 flex flex-wrap gap-x-16 gap-y-4">
          {(
            [
              ["This week", data.northStar.week],
              ["Last 30 days", data.northStar.month],
              ["All time", data.northStar.allTime],
            ] as const
          ).map(([label, value]) => (
            <div key={label}>
              <dt className="text-slate">{label}</dt>
              <dd className="text-display leading-none font-light tabular-nums">{value}</dd>
            </div>
          ))}
        </dl>
      </section>

      <div className="mt-block grid gap-x-14 gap-y-block lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
        <section aria-labelledby="admin-funnel">
          <Heading id="admin-funnel" note="Accounts, or visits before sign-up">
            Funnel
          </Heading>
          <table className="mt-3 w-full border-collapse text-left">
            <caption className="sr-only">Each step in the spec&apos;s order, over the last 7 and 30 days</caption>
            <thead>
              <tr className="border-b border-edge">
                <th scope="col" className={th}>
                  Step
                </th>
                <th scope="col" className={`${th} w-24 text-right whitespace-nowrap`}>
                  7 days
                </th>
                <th scope="col" className={`${th} w-24 text-right whitespace-nowrap`}>
                  30 days
                </th>
              </tr>
            </thead>
            <tbody>
              {data.funnel.map((step) => (
                <tr key={step.name} className="border-b border-rule">
                  <th scope="row" className={`${td} font-normal`}>
                    <span className="block">
                      {EVENT_LABELS[step.name]}
                      {VISIT_EVENTS.has(step.name) ? <span className="text-slate"> (visits)</span> : null}
                    </span>
                    <span
                      aria-hidden="true"
                      className="mt-1 block h-1 rounded-pill bg-azure"
                      style={{ width: `${(step.month / top) * 100}%`, minWidth: step.month ? 4 : 0 }}
                    />
                  </th>
                  <td className={`${td} text-right tabular-nums`}>{step.week}</td>
                  <td className={`${td} text-right tabular-nums`}>{step.month}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>

        <div className="flex flex-col gap-block">
          <section aria-labelledby="admin-spend">
            <Heading id="admin-spend" note="Since midnight UTC">
              Today&apos;s spend
            </Heading>
            <p className="mt-3 text-heading leading-none font-light tabular-nums">{money(spent)}</p>
            {data.spend.length === 0 ? (
              <p className="mt-3 text-slate">No uploads or mic sessions yet today.</p>
            ) : (
              <table className="mt-3 w-full border-collapse text-left">
                <caption className="sr-only">Calls and AI spend by kind, today</caption>
                <thead>
                  <tr className="border-b border-edge">
                    <th scope="col" className={th}>
                      Kind
                    </th>
                    <th scope="col" className={`${th} text-right`}>
                      Calls
                    </th>
                    <th scope="col" className={`${th} text-right`}>
                      Failed
                    </th>
                    <th scope="col" className={`${th} text-right`}>
                      Spend
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {data.spend.map((row) => (
                    <tr key={row.route} className="border-b border-rule">
                      <td className={td}>{row.route.replace(/_/g, " ")}</td>
                      <td className={`${td} text-right tabular-nums`}>{row.calls}</td>
                      <td className={`${td} text-right tabular-nums`}>{row.failed}</td>
                      <td className={`${td} text-right tabular-nums`}>{money(row.costUsd)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </section>

          <section aria-labelledby="admin-answers">
            <Heading id="admin-answers">What announcers told us</Heading>
            {data.feedback.length === 0 ? (
              <p className="mt-3 text-slate">No answers yet.</p>
            ) : (
              <ul className="mt-2">
                {data.feedback.map((row) => (
                  <li key={row.id} className="border-b border-rule py-3">
                    <p>{row.answer}</p>
                    <p className="mt-1 text-slate">
                      {row.question === "hard" ? "What was hard" : "What they tried to upload"} · {row.email} · {day(row.at)}
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      </div>

      <section aria-labelledby="admin-accounts" className="mt-block">
        <Heading id="admin-accounts" note={`${data.accounts.length.toLocaleString("en-US")} accounts, newest first`}>
          Accounts
        </Heading>
        <div className="mt-3 overflow-x-auto">
          <table className="w-full min-w-[880px] border-collapse text-left">
            <caption className="sr-only">Every account</caption>
            <thead>
              <tr className="border-b border-edge">
                {["Account", "Signed up", "Heard from", "Teams", "Games", "Full games", "Partner seats", "Last game", "Plan"].map((label) => (
                  <th key={label} scope="col" className={th}>
                    {label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {data.accounts.map((row) => (
                <tr key={row.id} className="border-b border-rule">
                  <td className={td}>
                    <span className="block">{row.name || "No name yet"}</span>
                    <span className="block text-slate">{row.email}</span>
                  </td>
                  <td className={td}>{day(row.signedUp)}</td>
                  <td className={td}>{row.heard ?? "–"}</td>
                  <td className={`${td} tabular-nums`}>{row.teams}</td>
                  <td className={`${td} tabular-nums`}>{row.games}</td>
                  <td className={`${td} tabular-nums`}>{row.fullGames}</td>
                  <td className={`${td} tabular-nums`}>{row.partnerGames}</td>
                  <td className={td}>{day(row.lastGame)}</td>
                  <td className={td}>{row.admin ? "Admin" : row.freeForever ? "Free forever" : "Free"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </main>
  );
}
