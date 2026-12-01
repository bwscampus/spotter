"use client";

import Link from "next/link";
import { useState } from "react";
import { Segmented } from "@/components/ds/Segmented";
import { Tag } from "@/components/ds/Tag";
import {
  leagueRecord,
  hasLeagueGames,
  overallRecord,
  resultOf,
} from "@/lib/schedule/record";
import type { ScheduleGame } from "@/lib/schedule/types";
import type { TeamGame, TeamPlayer } from "@/lib/teams/detail";
import { statsDate } from "@/lib/teams/detail";
import { statsView } from "@/lib/teams/statTables";
import { dayLabel } from "@/lib/ui/format";
import { gameDay } from "@/lib/game/drafts";
import { useToday } from "@/lib/ui/useToday";

const TH =
  "border-b-2 border-sb-ink bg-white px-3 py-2 text-left font-sb-mono text-xs font-semibold whitespace-nowrap";
const TD = "h-11 border-b border-sb-rule px-3 align-middle";
const NUM = `${TD} text-right font-sb-mono`;

function Empty({ children }: { children: React.ReactNode }) {
  return (
    <p className="m-0 border-2 border-sb-ink bg-white px-4 py-6 text-[15px]">
      {children}
    </p>
  );
}

const PlayerCells = ({ player }: { player: TeamPlayer }) => (
  <>
    <td className={`${TD} font-sb-mono font-semibold`}>
      {player.jersey ?? ""}
    </td>
    <th
      scope="row"
      className={`${TD} text-left font-semibold whitespace-nowrap`}
    >
      {[player.first, player.last].filter(Boolean).join(" ")}
    </th>
  </>
);

/** The Stats tab: the season stats saved for this team. Football has a tab per category (Passing, Rushing...). */
export function StatsTab({
  sport,
  players,
  uploadHref,
}: {
  sport: string;
  players: TeamPlayer[];
  uploadHref: string;
}) {
  const view = statsView(sport, players);
  const asOf = statsDate(players);
  const titles =
    view.kind === "numbers"
      ? view.tables.map((table) => table.title ?? "Season stats")
      : [];
  const [picked, setPicked] = useState(titles[0] ?? "");
  const category = titles.includes(picked) ? picked : titles[0];
  if (view.kind === "none") {
    return (
      <Empty>
        No stats yet.{" "}
        <Link href={uploadHref} className="font-semibold text-sb-ink underline">
          Upload a stats sheet
        </Link>{" "}
        and they show up here and in the player boxes.
      </Empty>
    );
  }
  return (
    <div className="flex flex-col gap-5">
      <p className="m-0 text-sm text-sb-ink-2">
        {asOf
          ? `Season stats as of ${dayLabel(asOf)}.`
          : "Season stats from your uploads."}
      </p>
      {view.kind === "lines" ? (
        <div className="relative overflow-x-auto border-2 border-sb-ink bg-white">
          <table className="w-full min-w-[640px] border-collapse text-[15px]">
            <caption className="sr-only">Season stat lines</caption>
            <thead>
              <tr>
                <th scope="col" className={TH}>
                  #
                </th>
                <th scope="col" className={TH}>
                  PLAYER
                </th>
                <th scope="col" className={TH}>
                  STAT LINES
                </th>
              </tr>
            </thead>
            <tbody>
              {view.rows.map((player) => (
                <tr key={player.id}>
                  <PlayerCells player={player} />
                  <td className={TD}>{player.lines.join(" · ")}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <>
          {titles.length > 1 && (
            <Segmented
              label="Category"
              name="stats-category"
              value={category}
              onChange={setPicked}
              options={titles.map((title) => ({ value: title, label: title }))}
            />
          )}
          {view.tables
            .filter((table) => (table.title ?? "Season stats") === category)
            .map((table) => (
              <section
                key={table.title ?? "stats"}
                aria-label={table.title ?? "Season stats"}
              >
                <div className="relative overflow-x-auto border-2 border-sb-ink bg-white">
                  <table className="w-full border-collapse text-[15px]">
                    <caption className="sr-only">
                      {table.title ?? "Season stats"}
                    </caption>
                    <thead>
                      <tr>
                        <th scope="col" className={TH}>
                          #
                        </th>
                        <th scope="col" className={TH}>
                          PLAYER
                        </th>
                        {table.columns.map((column) => (
                          <th
                            key={column.key}
                            scope="col"
                            className={`${TH} text-right`}
                          >
                            {column.label.toUpperCase()}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {table.rows.map((player) => (
                        <tr key={player.id}>
                          <PlayerCells player={player} />
                          {table.columns.map((column) => (
                            <td key={column.key} className={NUM}>
                              {typeof player.stats?.[column.key] === "number"
                                ? player.stats[column.key]
                                : ""}
                            </td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>
            ))}
        </>
      )}
      <p className="m-0 text-sm text-sb-ink-3">
        Blank means the upload didn&apos;t have it. We never fill in a number.
      </p>
    </div>
  );
}

const WHERE: Record<ScheduleGame["site"], string> = {
  H: "Home",
  A: "Away",
  N: "Neutral",
};

/** The Schedule tab: every game on the team's schedule in date order, played or not, and its record. */
export function ScheduleTab({
  games,
  uploadHref,
}: {
  games: ScheduleGame[] | null;
  uploadHref: string;
}) {
  // The announcer's own today: the server runs in UTC, which is tomorrow on a US evening.
  const today = useToday();
  if (games === null)
    return <Empty>Couldn&apos;t load the schedule. Reload to try again.</Empty>;
  if (games.length === 0) {
    return (
      <Empty>
        No schedule yet.{" "}
        <Link href={uploadHref} className="font-semibold text-sb-ink underline">
          Upload one
        </Link>{" "}
        to see results and what&apos;s next.
      </Empty>
    );
  }
  const record = `Record ${overallRecord(games)}${hasLeagueGames(games) ? ` · League ${leagueRecord(games)}` : ""}`;
  // The first game not yet played, from today on, is "NEXT".
  const next = [...games]
    .filter(
      (game) => today !== null && resultOf(game) === null && game.date >= today,
    )
    .sort((a, b) => a.date.localeCompare(b.date))[0];
  return (
    <div className="flex flex-col gap-3">
      <p className="m-0 font-sb-mono text-sm font-semibold">{record}</p>
      <div className="relative overflow-x-auto border-2 border-sb-ink bg-white">
        <table className="w-full min-w-[640px] border-collapse text-[15px]">
          <caption className="sr-only">Schedule and results</caption>
          <thead>
            <tr>
              {["DATE", "OPPONENT", "WHERE", "RESULT", "SCORE", "LEAGUE"].map(
                (head) => (
                  <th
                    key={head}
                    scope="col"
                    className={`${TH} ${head === "SCORE" ? "text-right" : ""}`}
                  >
                    {head}
                  </th>
                ),
              )}
            </tr>
          </thead>
          <tbody>
            {[...games]
              .sort((a, b) => a.date.localeCompare(b.date))
              .map((game, index) => {
                const result = resultOf(game);
                return (
                  <tr key={`${game.date}-${game.opponent}-${index}`}>
                    <td className={`${TD} font-sb-mono whitespace-nowrap`}>
                      {gameDay(game.date)}
                    </td>
                    <th scope="row" className={`${TD} text-left font-semibold`}>
                      {game.opponent}
                    </th>
                    <td className={TD}>{WHERE[game.site]}</td>
                    <td className={TD}>
                      {result ? (
                        <Tag
                          tone={
                            result === "W"
                              ? "ok"
                              : result === "L"
                                ? "stamp"
                                : "muted"
                          }
                        >
                          {result === "W" ? "W" : result === "L" ? "L" : "T"}
                        </Tag>
                      ) : game === next ? (
                        <Tag tone="muted">NEXT</Tag>
                      ) : null}
                    </td>
                    <td className={NUM}>
                      {result ? `${game.teamScore}-${game.opponentScore}` : ""}
                    </td>
                    <td className={TD}>{game.league ? "Yes" : ""}</td>
                  </tr>
                );
              })}
          </tbody>
        </table>
      </div>
    </div>
  );
}

const STATUS = {
  draft: { text: "SET UP", tone: "muted" },
  live: { text: "LIVE", tone: "stamp" },
  ended: { text: "CALLED", tone: "ok" },
} as const;

/** The Games tab: the games set up in StatCast that use this team. */
export function GamesTab({ games }: { games: TeamGame[] }) {
  if (games.length === 0) return <Empty>No games use this team yet.</Empty>;
  return (
    <div className="flex flex-col gap-3">
      <p className="m-0 text-sm text-sb-ink-2">
        Games you set up that use this team.
      </p>
      <div className="relative overflow-x-auto border-2 border-sb-ink bg-white">
        <table className="w-full min-w-[560px] border-collapse text-[15px]">
          <caption className="sr-only">Games that use this team</caption>
          <thead>
            <tr>
              {["DATE", "GAME", "STATUS"].map((head) => (
                <th key={head} scope="col" className={TH}>
                  {head}
                </th>
              ))}
              <th scope="col" className={TH}>
                <span className="sr-only">Open</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {games.map((game) => {
              const title = `${game.awaySchool ?? "?"} at ${game.homeSchool ?? "?"}`;
              const href =
                game.status === "draft"
                  ? `/games/new?draft=${encodeURIComponent(game.id)}`
                  : game.status === "live"
                    ? "/live"
                    : "/games";
              return (
                <tr key={game.id}>
                  <td className={`${TD} font-sb-mono whitespace-nowrap`}>
                    {gameDay(game.date)}
                  </td>
                  <th scope="row" className={`${TD} text-left font-semibold`}>
                    {title}
                  </th>
                  <td className={TD}>
                    <Tag tone={STATUS[game.status].tone}>
                      {STATUS[game.status].text}
                    </Tag>
                  </td>
                  <td className={`${TD} text-right`}>
                    <Link
                      href={href}
                      className="inline-flex min-h-11 items-center text-sb-ink underline hover:text-sb-stamp"
                    >
                      Open<span className="sr-only"> {title}</span>
                    </Link>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
