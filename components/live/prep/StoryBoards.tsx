"use client";

import { Fragment, useEffect, useLayoutEffect, useMemo, useRef, type CSSProperties, type ReactNode } from "react";
import { nameRoom, type LiveTeam } from "@/lib/live/board";
import { compared, hasMatchup, quarters, type Quarters } from "@/lib/live/prep/compare";
import { sideFacts } from "@/lib/live/prep/info";
import { ownBoxes } from "@/lib/live/prep/ownBoxes";
import { storiesOn, type RailStory } from "@/lib/storylines/types";
import { attachSchedules } from "../schedule";
import { barlow } from "./font";
import { gamesFit, hasGames, TeamGames } from "./Games";
import { ByQuarter, Matchup, StoryText, storyWords } from "./pieces";
import "./prep.css";

// =============================================================================
// What's beside and under the players on the live screen. Down each team's side
// (Jed, Dec 27 and 30): its numbers, its leaders, then its storylines. Along the
// bottom, its last five games and next two (./Games.tsx). Both teams always get
// the same blocks at the same heights, in every sport; what one of them doesn't
// have is said in words. A player's storyline starts with their number, and is
// lit while their tile is open (../lightStories.ts); a click checks one off
// (../checkOff.ts). Nothing scrolls and no storyline is left out (Jed, Dec 23).
// =============================================================================

type Props = {
  away: LiveTeam;
  home: LiveTeam;
  rail: readonly RailStory[];
  /** An uploaded board that draws its own storylines: nothing beside it. */
  bare?: boolean;
  /** Our own board's sport: team stats, leaders and games go with it. Without it (an uploaded sheet has its own), only storylines. */
  sport?: string;
  /** The teams have changed places (Jed, Dec 30): the home team is on the left. */
  flip?: boolean;
  children?: ReactNode;
};

/** The live screen's middle: the players (`children`, always one element, so a new storyline never draws them again) with everything else around them. */
export function BesideStories({ away, home, rail, bare = false, sport, flip = false, children }: Props) {
  const root = useRef<HTMLDivElement | null>(null);
  const split = !bare;
  useLayoutEffect(() => {
    if (split && root.current) fitBoards(root.current);
  }, [split, away, home, rail, sport, flip]);
  useEffect(() => {
    const el = root.current;
    if (!split || !el || typeof ResizeObserver === "undefined") return;
    // Its own size, and anything in it or beside it that grows after it was fitted: a late font, a team header taking a second line.
    // In the next frame, because fitting changes the very sizes watched here; fitted again, they come out the same and it rests.
    let frame = 0;
    const watch = new ResizeObserver(() => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => fitBoards(el));
    });
    for (const part of [el, ...el.querySelectorAll(".pb-told > *, .pb-team > header")]) watch.observe(part);
    return () => {
      cancelAnimationFrame(frame);
      watch.disconnect();
    };
  }, [split, away, home, rail, sport, flip]);
  useEffect(() => (root.current ? attachSchedules(root.current) : undefined), []);

  const longest = Math.max(...[away, home].map((team) => nameRoom(team.school || team.mascot)));
  const facts = useMemo(() => (split && sport ? sideFacts(away, home, sport) : null), [split, sport, away, home]);
  const byQuarter = useMemo(() => (split && sport ? quarters(away, home, sport) : []), [split, sport, away, home]);
  const compare = facts !== null && sport !== undefined && (byQuarter.length > 0 || hasMatchup(away, home, sport));
  // On our own board both sides are there as soon as either has something to say. Beside an uploaded sheet, a team with nothing pinned leaves its width to the players.
  const told = facts && (rail.length > 0 || facts.away.stats.length > 0 || facts.away.leaders.length > 0);
  const teams = flip ? [home, away] : [away, home];
  const [left, right] = teams.map((team) => {
    const stories = split ? storiesOn(rail, team.side) : [];
    return told || (!facts && stories.length) ? (
      <StoryBoard key={team.side} team={team} stories={stories} facts={facts?.[team.side]} byQuarter={byQuarter} compare={compare} longest={longest} />
    ) : null;
  });
  const side = facts ? "clamp(244px, 19%, 300px)" : "244px";
  const columns = [left && side, "minmax(0,1fr)", right && side].filter(Boolean).join(" ");
  const games = facts !== null && hasGames(away, home);
  return (
    <div
      ref={root}
      className="pb-fit relative grid min-h-0 gap-2 p-2"
      style={{ gridTemplateColumns: columns, gridTemplateRows: games ? "minmax(0,1fr) auto" : "minmax(0,1fr)" }}
      data-flipped={flip || undefined}
    >
      {left}
      <Fragment key="players">{children}</Fragment>
      {right}
      {games ? (
        <div key="games" className="pb-games-row" data-fit={gamesFit(away, home)} style={{ "--barlow": barlow.style.fontFamily } as CSSProperties}>
          {teams.map((team) => (
            <TeamGames key={team.side} team={team} them={team === away ? home : away} />
          ))}
        </div>
      ) : null}
      {told && compare ? <Compare key="compare" away={away} home={home} sport={sport} /> : null}
    </div>
  );
}

/** The two teams side by side and the score by quarter, over the players: drawn hidden, opened like a schedule (../schedule.ts). */
function Compare({ away, home, sport }: { away: LiveTeam; home: LiveTeam; sport: string }) {
  // What else their files said: notes, staff, stats only one of them has. The coach is under the team's name already.
  const own = useMemo(() => {
    const said = compared(away, home, sport);
    return [away, home].flatMap((team) => ownBoxes(team, sport, null, said).map((info) => ({ team, info })));
  }, [away, home, sport]);
  return (
    <section
      hidden
      data-schedule-panel="compare"
      className="pb-vars pb-compare"
      aria-label="The two teams compared"
      style={{ "--barlow": barlow.style.fontFamily } as CSSProperties}
    >
      <button type="button" data-schedule-close aria-label="Close the comparison">
        ×
      </button>
      <Matchup away={away} home={home} sport={sport} />
      <div>
        <ByQuarter away={away} home={home} sport={sport} />
        {own.length ? (
          <div className="pb-own">
            {own.flatMap(({ team, info }) => [
              <h2 key={`${team.side}:${info.key}`} className="pb-band">{`${team.school}: ${info.title}`}</h2>,
              ...info.rows.map(([label, value], i) => (
                <p key={`${team.side}:${info.key}:r${i}`}>
                  {label} <b>{value}</b>
                </p>
              )),
              ...(info.lines ?? []).map((line, i) => <p key={`${team.side}:${info.key}:l${i}`}>{line}</p>),
              ...(info.table ? [info.table.cols, ...info.table.rows] : [])
                .filter((cells) => cells.length)
                .map((cells, i) => <p key={`${team.side}:${info.key}:t${i}`}>{cells.filter(Boolean).join(" · ")}</p>),
            ])}
          </div>
        ) : null}
      </div>
    </section>
  );
}

/** TUNING, in letters: a longer school takes two lines beside Compare in a 244px board, at the smallest its name goes. */
const LONG_SCHOOL = 19;

type StoryBoardProps = {
  team: LiveTeam;
  stories: readonly RailStory[];
  facts?: ReturnType<typeof sideFacts>["away"];
  byQuarter?: readonly Quarters[];
  /** The longer of the two schools, in letters (nameRoom): both headers are set for it. */
  longest?: number;
  compare?: boolean;
};

export function StoryBoard({ team, stories, facts, byQuarter = [], compare = false, longest }: StoryBoardProps) {
  const numbers = new Map(team.players.map((player) => [player.id, player.jersey]));
  const count = stories.length === 1 ? "1 storyline" : `${stories.length} storylines`;
  const name = team.school || team.mascot;
  const room = longest ?? nameRoom(name);
  return (
    <aside
      className="pb-rail pb-told"
      data-side={team.side}
      data-long-head={room > LONG_SCHOOL || undefined}
      aria-label={`${name} ${facts ? "stats, leaders and " : ""}storylines`}
      style={
        { "--barlow": barlow.style.fontFamily, "--team": team.color, "--on-team": team.onColor, "--team-text": team.textColor, "--name": room } as CSSProperties
      }
    >
      <header>
        <h2>{name}</h2>
        {facts ? null : <span>{count}</span>}
        {compare ? (
          <button type="button" data-schedule="compare" aria-expanded="false" aria-label="Compare the two teams">
            Compare
          </button>
        ) : null}
      </header>
      {facts ? <SideFacts {...facts} /> : null}
      {facts && byQuarter.some((part) => part.rows.length) ? <OwnQuarters team={team} parts={byQuarter} /> : null}
      {facts ? <h3 className="pb-band">Storylines{stories.length ? <span>{stories.length}</span> : null}</h3> : null}
      {stories.length ? (
        <ul data-stories>
          {stories.map((story) => {
            const number = story.playerId ? numbers.get(story.playerId) : undefined;
            return (
              // The number isn't part of the words: checkOff.ts keeps a storyline by what it says.
              <li
                key={story.key}
                data-story
                data-story-key={story.key}
                data-check="story"
                data-words={storyWords(story)}
                data-story-player={story.playerId ?? undefined}
              >
                <span className="pb-told-no">{number ?? <i aria-hidden />}</span>
                <span>
                  <StoryText story={story} />
                </span>
              </li>
            );
          })}
        </ul>
      ) : (
        <p data-none>No storylines pinned</p>
      )}
    </aside>
  );
}

/** The team's score by quarter and its opponents', in the same three lines for both teams. */
function OwnQuarters({ team, parts }: { team: LiveTeam; parts: readonly Quarters[] }) {
  const part = parts.find(({ rows }) => rows.some((row) => row.side === team.side));
  const rows = part?.rows.filter((row) => row.side === team.side).slice(0, 2) ?? [];
  return (
    <section data-block="quarters">
      <h3 className="pb-band">{(part ?? parts[0]).title}</h3>
      <div className="pb-own-quarters">
        {part ? (
          <table>
            {part.cols.length ? (
              <thead>
                <tr>
                  <td />
                  {part.cols.map((col, i) => (
                    <th key={i} scope="col">
                      {col}
                    </th>
                  ))}
                </tr>
              </thead>
            ) : null}
            <tbody>
              {rows.map((row, i) => (
                <tr key={i}>
                  <th scope="row">
                    {row.label === team.school ? "Scored" : row.label === "Opponents" ? "Allowed" : row.label.replace(`${team.school}: `, "")}
                  </th>
                  {row.cells.map((cell, n) => (
                    <td key={n}>{cell}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <p>Not in this team&apos;s files</p>
        )}
      </div>
    </section>
  );
}

/** The team's numbers and leaders. Every label is there for both teams; a number one of them doesn't have leaves its place empty. */
function SideFacts({ stats, leaders }: ReturnType<typeof sideFacts>["away"]) {
  return (
    <>
      {stats.length ? (
        <section data-block="stats">
          <h3 className="pb-band">Team stats</h3>
          <dl className="pb-nums">
            {stats.map(({ label, value }) => (
              <div key={label}>
                <dd>{value}</dd>
                <dt>{label}</dt>
              </div>
            ))}
          </dl>
        </section>
      ) : null}
      {leaders.length ? (
        <section data-block="leaders">
          <h3 className="pb-band">Leaders</h3>
          <dl className="pb-leads">
            {leaders.map(({ label, value }, i) => (
              <div key={label}>
                <dt>{label}</dt>
                <dd>{value ?? (i === 0 && leaders.every((fact) => !fact.value) ? <i>No player stats yet</i> : null)}</dd>
              </div>
            ))}
          </dl>
        </section>
      ) : null}
    </>
  );
}

/** TUNING, in px: the biggest and smallest the storylines' type goes (14, Jed, Jan 2: "they definitely seem too big right now"; 13 is the board's floor: Jed, Dec 21). */
const TYPE = { most: 14, least: 13, step: 0.5 };

/** Under this much of their size, the storylines can't be read: the numbers above them go instead. Only in a window half a laptop's, or a small one with 12 of the longest there are. */
const SLIM = 0.6;

/**
 * Both boards in the same type, as big as fits. The storylines make the room (Jed, Jan 2): smaller type, then closer lines
 * (data-tight), then a board's last storylines give up their support lines (each is still on its player). The score by
 * quarter stays through all of that, and leaves only when the storylines would go under 13px, or when it's too wide for the board itself: Compare has it too.
 */
function fitBoards(root: HTMLElement) {
  const boards = [...root.querySelectorAll<HTMLElement>(".pb-told")];
  const over = (board: HTMLElement) => board.scrollHeight - board.clientHeight > 1;
  const lists = boards.flatMap((board) => board.querySelector<HTMLElement>("[data-stories]") ?? []);
  for (const list of lists) list.style.zoom = "";
  root.removeAttribute("data-tight");
  root.removeAttribute("data-slim");
  root.removeAttribute("data-no-quarters");
  for (const board of boards) {
    for (const item of board.querySelectorAll("[data-brief]")) item.removeAttribute("data-brief");
  }
  const sized = () => {
    for (let size = TYPE.most; size >= TYPE.least; size -= TYPE.step) {
      root.style.setProperty("--told", `${size}px`);
      if (!boards.some(over)) return true;
    }
    return false;
  };
  const fits = () => {
    root.removeAttribute("data-tight");
    if (sized()) return true;
    // Still at the smallest type: closer lines never make a smaller window's storylines bigger.
    root.setAttribute("data-tight", "");
    if (!boards.some(over)) return true;
    for (const board of boards) {
      for (const item of [...board.querySelectorAll<HTMLElement>("[data-story]")].reverse()) {
        if (!over(board)) break;
        item.setAttribute("data-brief", "");
      }
    }
    return !boards.some(over);
  };
  const cut = (el: HTMLElement) => el.scrollWidth > el.clientWidth + 1;
  const byQuarter = [...root.querySelectorAll<HTMLElement>(".pb-own-quarters")];
  if (!byQuarter.some(cut) && fits()) return;
  if (byQuarter.length) {
    for (const item of root.querySelectorAll("[data-brief]")) item.removeAttribute("data-brief");
    root.setAttribute("data-no-quarters", "");
    if (fits()) return;
  }
  // Whatever is still too long is drawn smaller, like a team's panel, sooner than scrolled or cut: the same on both
  // sides. Wrapping changes with the size, so it's measured again until it fits.
  const shrink = () => {
    let zoom = 1;
    for (let tries = 0; tries < 6; tries++) {
      const past = lists.map((list) => {
        const board = list.closest<HTMLElement>(".pb-told")!;
        return 1 - (board.scrollHeight - board.clientHeight) / (parseFloat(getComputedStyle(list).height) * (parseFloat(list.style.zoom) || 1));
      });
      const by = Math.min(1, ...past);
      if (by === 1) break;
      zoom *= Math.max(0.1, by);
      for (const list of lists) list.style.zoom = String(zoom);
    }
    return zoom;
  };
  if (shrink() >= SLIM || !root.querySelector(".pb-told > section")) return;
  root.setAttribute("data-slim", "");
  for (const list of lists) list.style.zoom = "";
  shrink();
}
