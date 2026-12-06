import type { Metadata } from "next";
import Link from "next/link";
import { ButtonLink } from "@/components/ds/Button";
import { BottomBar, TopBar } from "@/components/ds/Chrome";
import { NavTabs } from "@/components/ds/Tabs";
import { SEASON_NOTICE_DAYS, SEASON_STARTS } from "@/lib/email/offSeason";
import { EmailFrame } from "./EmailFrame";
import { SAMPLE_EMAILS } from "./fakeEmails";

export const metadata: Metadata = { title: "Sample emails: StatCast styleguide" };

const date = (month: number, day: number, less = 0) =>
  new Date(Date.UTC(2027, month - 1, day - less)).toLocaleDateString("en-US", { month: "long", day: "numeric", timeZone: "UTC" });

// Every game-day, recap, tip and season email, with made-up games (Jed, Dec 6:
// see every email rendered before any is sent), and the season calendar.
export default function SampleEmailsPage() {
  return (
    <div className="bg-booth flex min-h-screen flex-col">
      <TopBar
        tabs={<NavTabs items={[{ label: "Styleguide", href: "/dev/styleguide" }]} current="Styleguide" label="Styleguide" />}
        actions={<ButtonLink href="/dev/styleguide/unsubscribe">Sample unsubscribe page</ButtonLink>}
      />
      <main className="mx-auto w-full max-w-[1120px] flex-1 px-gutter pt-block pb-block">
        <h1 className="text-hero font-light">Emails</h1>
        <p className="mt-4 max-w-[60ch] text-lead text-slate">
          Everything StatCast sends about games, drawn as an email app shows it. Made-up games and players; nothing here is sent.
        </p>

        <ul className="mt-block flex flex-col gap-block">
          {SAMPLE_EMAILS.map((sample) => (
            <li key={sample.key} id={sample.key} className="grid gap-8 md:grid-cols-[280px_1fr]">
              <div>
                <h2 className="text-title font-light">{sample.title}</h2>
                <p className="mt-2 text-slate">{sample.when}</p>
                <p className="mt-6 text-slate">Subject</p>
                <p className="mt-1">{sample.email.subject}</p>
                <Link href={`/dev/styleguide/emails/${sample.key}`} className="mt-6 inline-block text-azure underline">
                  Open on its own
                </Link>
              </div>
              <EmailFrame title={sample.title} html={sample.email.html} />
            </li>
          ))}
        </ul>

        <section aria-labelledby="seasons" className="mt-block">
          <h2 id="seasons" className="text-heading font-light">
            Season calendar
          </h2>
          <p className="mt-4 max-w-[60ch] text-slate">
            When each sport usually starts for US high schools. The season email goes {SEASON_NOTICE_DAYS} days before, to accounts that call that sport. A
            draft for Jed to correct.
          </p>
          <table className="mt-6 w-full max-w-[720px]">
            <thead>
              <tr className="border-b border-rule text-left text-slate">
                <th className="py-2 pr-6 font-normal">Sport</th>
                <th className="py-2 pr-6 font-normal">Season starts</th>
                <th className="py-2 font-normal">Email goes</th>
              </tr>
            </thead>
            <tbody>
              {SEASON_STARTS.map((season) => (
                <tr key={season.sport} className="border-b border-rule">
                  <td className="py-3 pr-6">{season.label}</td>
                  <td className="py-3 pr-6">{date(season.month, season.day)}</td>
                  <td className="py-3">{date(season.month, season.day, SEASON_NOTICE_DAYS)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      </main>
      <BottomBar />
    </div>
  );
}
