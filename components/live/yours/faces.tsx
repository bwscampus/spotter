import { Fragment, type CSSProperties, type ReactNode } from "react";
import type { LivePlayer, LiveTeam } from "@/lib/live/board";
import type { StatTable } from "@/lib/live/prep/stats";
import { leaderKey, noteKey, storyKey, teamKey } from "@/lib/live/said/items";
import type { RailStory } from "@/lib/storylines/types";
import { leadNote, noteParts, noteWords, type Mark } from "@/lib/yourBoard/contents";
import type { Info } from "@/lib/yourBoard/info";
import type { BioPart, Face, Look } from "@/lib/yourBoard/layout";
import { chipStat, isBelow, isOneLine, isWideTable, noteWidth, shortSpot, type InfoPart, type Item } from "@/lib/yourBoard/plan";
import { apart, numbersFor, openNumbers, restStats, SAYS_ITSELF, secondStats, statParts, telling, type Stat } from "@/lib/yourBoard/stats";
import { chipText, nameRoom } from "../prep/numbers";
import { StoryText } from "../prep/pieces";

// What goes in each piece of an uploaded board. Every player is drawn once
// with four faces (a number and a name, their place at rest, a narrow one
// beside an open teammate, and open), and opening only flips which one shows.

type TileItem = Extract<Item, { is: "tile" }>;
export const vars = (values: Record<string, string | number>) => values as unknown as CSSProperties;

/** A note's words, with what its writer highlighted in the color they used. */
export function Note({ text }: { text: string }) {
  return (
    <>
      {noteParts(text).map((part, i) =>
        part.mark === "bold" ? (
          <b key={i}>{part.text}</b>
        ) : part.mark ? (
          <mark key={i} data-mark={part.mark}>
            {part.text}
          </mark>
        ) : (
          <Fragment key={i}>{part.text}</Fragment>
        ),
      )}
    </>
  );
}
const marked = (mark: Mark | null, words: string) => `[[${mark ?? "bold"}:${words}]]`;

const hands = ({ bats, throws }: LivePlayer) => [bats && `Bats ${bats}`, throws && `Throws ${throws}`].filter(Boolean).join(", ");
const shortHands = ({ bats, throws }: LivePlayer) => (bats && throws ? `${bats}/${throws}` : (bats ?? throws ?? ""));

function bioOf(item: TileItem, parts: readonly BioPart[], full = false): string[] {
  const { player, position } = item.placed;
  const value: Record<BioPart, string | null | undefined> = {
    position: full ? position : shortSpot(position),
    year: player.grade,
    height: player.height,
    weight: player.weight,
    home: player.hometown,
    from: player.extra?.from,
    hands: full ? hands(player) : shortHands(player),
  };
  return parts.flatMap((part) => value[part] || []);
}

/** What's worth saying at rest, the most useful first: their storyline or tag, how they've been going, then their notes. */
export function restNotes(item: TileItem, stories: readonly RailStory[], sport: string, mark: Mark | null): string[] {
  const { player, kind } = item.placed;
  const { face } = item;
  const recent = face.last ? numbersFor(player, kind, sport).recent : null;
  const own = [...(player.extra?.notes ?? []), ...player.facts].map((note) => leadNote(note, mark));
  const told = own.some((note) => /^last (game|match|time out|out|start|weekend)/i.test(noteWords(note)));
  const first = [
    ...stories.slice(0, 1).map((s) => marked(mark, chipText(s.headline, player.last).replace(/[.]$/, ""))),
    ...(player.extra?.tag ? [/\[\[/.test(player.extra.tag) ? player.extra.tag : marked(mark, player.extra.tag)] : []),
  ];
  const notes = [
    ...first,
    ...(first.length ? [] : own.slice(0, 1)),
    ...(recent && !told ? [`${marked(mark, recent.label === "Last" ? "Last game" : recent.label)} ${recent.text}`] : []),
    ...own,
  ];
  const seen = new Set<string>();
  return notes.filter((note) => {
    const words = noteWords(note).toLowerCase();
    return !seen.has(words) && Boolean(seen.add(words));
  });
}

/** Words in a line, commas between them. What doesn't fit drops off whole, with its comma, never cut in the middle. */
function Run({ parts, by = ",", className, wide }: { parts: readonly string[]; by?: string; className: string; wide?: number | null }) {
  return (
    <span className={className} style={wide ? { flex: `0 1 ${wide}px` } : undefined}>
      <span className="yb-run">
        {parts.map((part, i) => (
          <span key={i} data-by={by}>
            {part}
          </span>
        ))}
      </span>
    </span>
  );
}

/** A strip's numbers are as big as fits: `--s` ems of figures, and what the labels and gaps take. */
function strip(stats: readonly Stat[], cell: boolean) {
  let [ems, fixed] = [0, 16 + (cell ? 58 : 0) + 6 * (stats.length - 1)];
  for (const { label, value } of stats) {
    const em = [...value].reduce((w, c) => w + (/[.,:]/.test(c) ? 0.24 : /[-/]/.test(c) ? 0.36 : 0.5), 0);
    const words = [...label].reduce((w, c) => w + (/[ILl/ ]/.test(c) ? 4.5 : /[%MW]/.test(c) ? 11 : 8.8), 0);
    if (em * 18 > words) ems += em;
    else fixed += words;
  }
  return { "--s": Math.max(0.1, ems).toFixed(2), "--f": Math.ceil(fixed) };
}

function Cells({
  item,
  stats,
  second,
  look,
  sport,
}: {
  item: TileItem;
  stats: readonly Stat[];
  second: ReturnType<typeof secondStats>;
  look: Look;
  sport: string;
}) {
  const { face, dress } = item;
  if (!stats.length) return null;
  if (face.form === "line") {
    const parts = statParts(telling(stats, sport));
    return parts.length || dress.line ? <Run parts={parts} className={dress.lines === 2 ? "yb-line yb-line2" : "yb-line"} wide={dress.line} /> : null;
  }
  // In columns every number keeps its place; an empty one says nothing.
  const shown = dress.labels ? dress.labels.map((label) => ({ label, value: stats.find((s) => s.label === label)?.value ?? "" })) : telling(stats, sport);
  if (!shown.length) return null;
  return (
    <span
      className="yb-stats"
      data-form={face.form}
      data-set={dress.cells ? "" : undefined}
      style={{
        ...vars({
          "--n": shown.length > 7 && !dress.cells ? Math.ceil(shown.length / 2) : shown.length,
          ...(dress.cells ? {} : strip(shown, look.number === "cell")),
        }),
        ...(dress.cells ? { gridTemplateColumns: dress.cells } : {}),
      }}
    >
      {shown.map(({ label, value }, i) => (
        <span key={label} data-none={value ? undefined : ""}>
          <b>{value}</b>
          <small>{label}</small>
          {second?.values[i] ? <i>{second.values[i]}</i> : null}
        </span>
      ))}
    </span>
  );
}

const Say = ({ player }: { player: LivePlayer }) =>
  player.respelling ? (
    <em className="yb-say" style={vars({ "--says": player.respelling.length })}>
      {player.respelling}
    </em>
  ) : null;

/** The number, with the position under it on boards that keep them together. */
function Jersey({ item, look }: { item: TileItem; look: Look }) {
  const { face, placed } = item;
  const under =
    face.shape === "name" ? null : look.number === "cell" || (look.number === "block" && face.shape === "row" && !face.bio.length) ? placed.position : null;
  return (
    <span className="yb-no">
      <b>{placed.player.jersey}</b>
      {under ? <i>{under}</i> : null}
    </span>
  );
}

/** The name the way the board writes it, its pronunciation, and as much of the bio as there are lines for (`--sub`). */
function Name({ item, look, bio, below = false }: { item: TileItem; look: Look; bio: string[]; below?: boolean }) {
  const { player } = item.placed;
  const { face, dress, stacked } = item;
  const alone = face.shape === "name";
  const oneLine = isOneLine(face, look);
  const above = look.first === "above" && !oneLine;
  const inline = dress.say === "name" && !stacked;
  const row = face.shape === "row";
  const room = nameRoom(player.last);
  // Over a last name there's room for where they play, and which way they bat; the rest goes under it.
  const spot = above && row && bio.length && bio[0] === shortSpot(item.placed.position) ? bio[0] : null;
  const both = spot && bio.length === 2 && face.bio.at(-1) === "hands" ? bio[1] : null;
  const rest = both ? [] : spot ? bio.slice(1) : bio;
  const given = player.first ? <span className="yb-given">{player.first}</span> : null;
  // What's beside a name goes whole or not at all. A wide table's row has nothing under the name, so all of it is there.
  const wide = isWideTable(face, item.columns);
  const says = inline && !above && !alone;
  const others = oneLine || wide ? rest : [];
  return (
    <span className="yb-who" data-long={room > 12 ? "very" : room > 10 ? "more" : room > 8.5 ? "" : undefined}>
      {above && !alone ? (
        <span className="yb-first">
          {player.first ? <span>{player.first}</span> : null}
          {spot ? <span>{spot}</span> : null}
          {both ? <span>{both}</span> : null}
          {inline ? <Say player={player} /> : null}
        </span>
      ) : null}
      <span className="yb-name">
        {(look.first === "before" || look.first === "with" || (oneLine && look.first === "above")) && !alone ? given : null}
        <span className="yb-last">{player.last}</span>
        {look.first === "after" && !alone ? given : null}
        {(says && player.respelling) || others.length ? (
          <span className="yb-aside">
            {says ? <Say player={player} /> : null}
            {others.map((part, i) => (
              <span key={i}>{part}</span>
            ))}
          </span>
        ) : null}
      </span>
      {oneLine || wide || alone || !(row || below) || (inline && !rest.length) ? null : (
        <span className="yb-sub">
          {inline ? null : <Say player={player} />}
          {rest.map((part, i) => (
            <span key={i} data-long={part.length > 14 || undefined}>
              {part}
            </span>
          ))}
        </span>
      )}
    </span>
  );
}

const Bio = ({ parts, player, says }: { parts: string[]; player: LivePlayer; says: boolean }) =>
  parts.length || (says && player.respelling) ? (
    <span className="yb-bio" data-says={says && player.respelling ? "" : undefined}>
      {says ? <Say player={player} /> : null}
      {parts.map((part, i) => (
        <span key={i}>{part}</span>
      ))}
    </span>
  ) : null;

const Notes = ({ notes }: { notes: readonly string[] }) =>
  notes.length ? (
    <span className="yb-notes">
      {notes.map((note, i) => (
        <span key={i} data-w={noteWidth(note)}>
          <Note text={note} />
        </span>
      ))}
    </span>
  ) : null;

/** A player's place at rest: a number and a name when room is short, else what the board shows for them. */
export function RestFace({ item, stories, sport, look }: { item: TileItem; stories: readonly RailStory[]; sport: string; look: Look }) {
  const { placed, face, group, dress, stacked } = item;
  const { player } = placed;
  const alone = face.shape === "name";
  const stats = alone ? [] : restStats(placed, face, sport);
  const second = alone ? null : secondStats(placed, face, sport);
  const notes = alone ? [] : restNotes(item, stories, sport, look.mark).slice(0, face.notes + 4);
  const bio = bioOf(item, face.bio);
  const chip = group && group.block && !alone ? chipStat(placed, face, sport) : null;
  const cells = <Cells item={item} stats={stats} second={second} look={look} sport={sport} />;
  // A whole name in big type goes over the number, with the bio beside it.
  const below = isBelow(face, look, stacked);
  return (
    <button type="button" data-face="rest" aria-label={`Open ${player.first} ${player.last}`} className="yb-rest" draggable={false}>
      <span className="yb-chip">
        <b>{player.jersey}</b>
        <span>{player.last}</span>
        {chip ? <small>{chip}</small> : null}
      </span>
      <Beside player={player} stats={apart(telling(stats, sport)).slice(0, 4)} />
      {face.shape === "row" ? (
        <RowFace item={item} look={look} sport={sport} stats={stats} second={second} cells={cells} bio={bio} notes={notes} />
      ) : (
        <span
          className="yb-face"
          data-shape={face.shape}
          data-at={face.at}
          data-stacked={stacked ? "" : undefined}
          data-below={below ? "" : undefined}
          data-strip={dress.strip ? "" : undefined}
        >
          {look.number === "cell" && !alone ? <Jersey item={item} look={look} /> : null}
          <span className="yb-main">
            {face.bar ? <Bar item={item} sport={sport} bio={bio} stats={stats} /> : null}
            <span className="yb-top">
              {look.number === "cell" && !alone ? null : <Jersey item={item} look={look} />}
              <Name item={item} look={look} bio={below ? bio : []} below={below} />
              {face.at === "beside" ? cells : null}
            </span>
            {alone || below ? null : <Bio parts={face.bar ? [] : bio} player={player} says={stacked || dress.say === "under"} />}
            {face.at === "beside" ? null : cells}
            {second && face.form !== "columns" ? <SecondLine second={second} /> : null}
            <Notes notes={notes} />
          </span>
        </span>
      )}
    </button>
  );
}

/** Squeezed next to an open teammate: the number, the name and a few numbers, one under another. */
const Beside = ({ player, stats }: { player: LivePlayer; stats: readonly Stat[] }) => (
  <span className="yb-beside">
    <b>{player.jersey}</b>
    <span>{player.last}</span>
    <span>
      {stats.map(({ label, value }) => (
        <span key={label}>
          <b>{value}</b> {SAYS_ITSELF.test(label) ? null : <small>{label}</small>}
        </span>
      ))}
    </span>
  </span>
);

/** "Career 112 · 1,640 · 12": as many whole numbers as there's room for. */
const SecondLine = ({ second }: { second: NonNullable<ReturnType<typeof secondStats>> }) => (
  <span className="yb-second">
    <span className="yb-run">
      {second.values.filter(Boolean).map((value, i) => (
        <span key={i} data-by={i ? "·" : ""}>
          {i ? null : <small>{second.name}</small>} {value}
        </span>
      ))}
    </span>
  </span>
);

/** A row's second line, said the way its first one is: "Career 112 rec, 1,640 yds, 12 TD". */
function SecondRun({
  second,
  stats,
  face,
  player,
}: {
  second: NonNullable<ReturnType<typeof secondStats>>;
  stats: readonly Stat[];
  face: Face;
  player: LivePlayer;
}) {
  const labels = face.stats.length ? face.stats : stats.map((s) => s.label);
  const parts = statParts(second.values.flatMap((value, i) => (value ? [{ label: labels[i] ?? "", value }] : [])));
  return <Run parts={[`${second.name} ${parts[0]}`, ...parts.slice(1)]} className="yb-second" key={player.id} />;
}

/** The bar over a player: who they are on the left; their season, or their season high, on the right. */
function Bar({ item, sport, bio, stats }: { item: TileItem; sport: string; bio: string[]; stats: readonly Stat[] }) {
  const high = item.placed.player.extra?.lines.find((line) => /high/i.test(line.label));
  const best = item.face.form === "line" ? null : high ? `${high.label} ${high.text}` : seasonHigh(item, sport);
  return (
    <span className="yb-bar">
      <span>{bio.join("  ")}</span>
      {item.face.form === "line" && stats.length ? <Run parts={statParts(telling(stats, sport))} className="yb-barline" /> : best ? <span>{best}</span> : null}
    </span>
  );
}
function seasonHigh(item: TileItem, sport: string): string | null {
  if (sport !== "basketball") return null;
  const { season = [], games = [] } = item.placed.player;
  const said = season.flatMap((line) => /\b(?:HIGH|HI)\s+(\d+)/.exec(line)?.[1] ?? []).map(Number);
  const points = games.flatMap((g) => /\bPTS:?\s*(\d+)/i.exec(g.line)?.[1] ?? []).map(Number);
  const most = said.length ? Math.max(...said) : points.length > 3 ? Math.max(...points) : null;
  return most === null ? null : `Season high ${most}`;
}

function RowFace({
  item,
  look,
  sport,
  stats,
  second,
  cells,
  bio,
  notes,
}: {
  item: TileItem;
  look: Look;
  sport: string;
  stats: readonly Stat[];
  second: ReturnType<typeof secondStats>;
  cells: ReactNode;
  bio: string[];
  notes: string[];
}) {
  const { face, columns, template, dress } = item;
  if (columns && template) {
    const labels = face.stats.length ? face.stats : columns;
    const cell = (label: string) => {
      const value = stats.find((s) => s.label === label)?.value;
      const under = second?.values[labels.indexOf(label)];
      return (
        <span key={label} className="yb-cell">
          <b>{value}</b>
          {under ? <i>{under}</i> : null}
        </span>
      );
    };
    const wide = isWideTable(face, columns);
    return (
      <span className="yb-face" data-shape="row" data-under={wide || undefined}>
        <span className="yb-row" data-table="" style={{ gridTemplateColumns: template }}>
          {face.at === "before" ? columns.map(cell) : null}
          <Jersey item={item} look={look} />
          <Name item={item} look={look} bio={bio} />
          {face.at === "before" ? null : columns.map(cell)}
          {wide ? null : <Notes notes={notes} />}
        </span>
        {wide ? <Notes notes={notes} /> : null}
      </span>
    );
  }
  // With the season in the bar over them, the row has what's left.
  const barred = face.bar && face.form === "line";
  const under = face.at === "under";
  const row = (
    <span className="yb-row" data-form={face.form} data-at={face.at} style={vars({ "--who": `${dress.who}%` })}>
      {face.at === "before" ? cells : null}
      {look.number === "block" && face.bar ? null : <Jersey item={item} look={look} />}
      <Name item={item} look={look} bio={face.bar ? [] : bio} />
      {face.at === "beside" && !barred ? cells : null}
      {dress.bare && !barred ? null : (
        <span className="yb-tail">
          {under && !barred ? cells : null}
          {second && under ? <SecondRun second={second} stats={stats} face={face} player={item.placed.player} /> : null}
          <Notes notes={notes} />
        </span>
      )}
    </span>
  );
  if (!face.bar)
    return (
      <span className="yb-face" data-shape="row" data-slim={isOneLine(face, look) || undefined}>
        {row}
      </span>
    );
  return (
    <span className="yb-face" data-shape="row" data-bar="">
      {look.number === "block" ? <Jersey item={item} look={look} /> : null}
      <span className="yb-barred">
        <Bar item={item} sport={sport} bio={bio} stats={stats} />
        {row}
      </span>
    </span>
  );
}

// -----------------------------------------------------------------------------
// Open
// -----------------------------------------------------------------------------

export function OpenFace({ item, stories, sport, look }: { item: TileItem; stories: readonly RailStory[]; sport: string; look: Look }) {
  const { player } = item.placed;
  const { tables, more, lines } = openNumbers(item.placed, item.face, sport);
  const about = bioOf(item, ["position", "year", "height", "weight", "hands", "home", "from"], true);
  const own = player.extra;
  return (
    <article data-face="open" hidden aria-label={`${player.first} ${player.last}, open`} className="yb-open">
      <header>
        <span className="yb-no">
          <b>{player.jersey}</b>
        </span>
        <div>
          <p>
            <b>{player.first}</b> {player.respelling ? <em className="yb-say">{player.respelling}</em> : null}
          </p>
          <h4 style={vars({ "--len": nameRoom(player.last) })}>{player.last}</h4>
        </div>
        <span data-partner-tag className="yb-partner">
          Opened by your partner
        </span>
        <button type="button" data-close aria-label={`Close ${player.first} ${player.last}`}>
          ×
        </button>
      </header>
      {about.length ? <p className="yb-about">{about.join(", ")}</p> : null}
      <div className="yb-body">
        {stories.length || own?.tag || own?.notes.length || player.facts.length ? (
          <div className="yb-told">
            {stories.map((story) => (
              <p key={story.key} data-check="story" data-item={storyKey(story.key)} className="yb-story">
                <StoryText story={story} />
              </p>
            ))}
            {own?.tag ? (
              <p data-check="fact" className="yb-tagged">
                <Note text={own.tag} />
              </p>
            ) : null}
            {[...(own?.notes ?? []), ...player.facts].map((note, i) => (
              <p key={i} data-check="fact">
                <Note text={leadNote(note, look.mark)} />
              </p>
            ))}
          </div>
        ) : null}
        {tables.length || more.length || lines.length ? (
          <div className="yb-tables">
            {tables.map((table, i) => (
              <Stats key={i} table={table} />
            ))}
            {more.length ? (
              <dl className="yb-more">
                {more.map(({ label, value }) => (
                  <div key={label} data-check="stat" data-words={`Season ${label}`}>
                    <dt>{label}</dt> <dd>{value}</dd>
                  </div>
                ))}
              </dl>
            ) : null}
            {lines.map((line, i) => (
              <p key={i} data-check="fact" className="yb-extra">
                <b>{line.label}</b> {line.text}
              </p>
            ))}
          </div>
        ) : null}
      </div>
    </article>
  );
}

/** The season / recent / last game / totals table. A scoring word puts the scoring columns first: CSS order, no render. */
function Stats({ table }: { table: StatTable }) {
  return (
    <table style={vars({ "--n": table.cols.length })}>
      <thead>
        <tr>
          <td />
          {table.cols.map((col, i) => (
            <th key={i} scope="col" data-scoring-stat={col.scoring ? "" : undefined}>
              {col.label}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {table.rows.map((row) => (
          <tr key={row.name}>
            <th scope="row">{row.name}</th>
            {row.cells.map((cell, i) => (
              <td
                key={i}
                data-scoring-stat={table.cols[i].scoring ? "" : undefined}
                {...(cell === null ? {} : { "data-check": "stat", "data-words": `${row.name} ${table.cols[i].label}` })}
              >
                {cell}
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

// -----------------------------------------------------------------------------
// Team info
// -----------------------------------------------------------------------------

const LEADS: Partial<Record<Info["kind"], string>> = { coach: "Coach", last: "Last game", next: "Next game", upcoming: "Next two games", starters: "Starters" };

/** One game under "Next two games" would be wrong: those say what they have ("After that"). */
const leadOf = (info: Info) => (info.kind === "upcoming" ? info.title : (LEADS[info.kind] ?? info.title));

/** `colors`: a square of whose row it is, when a table has both teams'. */
function InfoBody({ info, colors, team, sport }: { info: Info; colors?: readonly string[]; team?: LiveTeam; sport: string }) {
  const named = itemOf(info, team, sport);
  return (
    <>
      {info.lines.map((line, i) => (
        <p key={i} data-check="fact" data-item={named.line(line)}>
          <Note text={leadNote(line, null)} />
        </p>
      ))}
      {info.pairs.length ? (
        <dl>
          {info.pairs.map(([label, value], i) => (
            <div key={`${label}-${i}`} data-check="fact" data-item={named.pair(label, value)}>
              <dt>{label}</dt> <dd>{value}</dd>
            </div>
          ))}
        </dl>
      ) : null}
      {info.table ? (
        <table>
          {info.table.cols.length ? (
            <thead>
              <tr>
                {info.table.cols.map((col, i) => (
                  <th key={i} scope="col">
                    {col}
                  </th>
                ))}
              </tr>
            </thead>
          ) : null}
          <tbody>
            {info.table.rows.map((row, r) => (
              <tr key={r} data-check="fact" data-item={named.line(row.join(" "))}>
                {row.map((cell, i) =>
                  i === 0 ? (
                    <th key={i} scope="row">
                      {colors ? <i aria-hidden style={{ background: colors[r] }} /> : null}
                      {cell}
                    </th>
                  ) : (
                    <td key={i}>{cell}</td>
                  ),
                )}
              </tr>
            ))}
          </tbody>
        </table>
      ) : null}
    </>
  );
}

/** The boxes voice can gray (Jed, Jan 1): never the coach, score by quarter, results or schedules, nor one of something else, which could hold anything. */
const VOICED: ReadonlySet<string> = new Set<Info["kind"]>(["stats", "leaders", "notes"]);

/** What a box's lines and numbers are called when they go gray. Undefined for a box that's only clicked. */
function itemOf(info: Info, team: LiveTeam | undefined, sport: string) {
  const voiced = team && VOICED.has(info.kind) ? team : null;
  return {
    line: (line: string) => (voiced ? noteKey(voiced.side, line) : undefined),
    pair: (label: string, value: string) =>
      !voiced
        ? undefined
        : info.kind === "leaders"
          ? leaderKey(voiced, sport, label, value)
          : info.kind === "stats"
            ? teamKey(voiced.side, label)
            : noteKey(voiced.side, `${label} ${value}`),
  };
}

const isLine = (info: Info) => info.lines.length === 1 && !info.pairs.length && !info.table;

/** Both teams' lines in one box, a team's first line under its name, turn about, so the start of the box has both. */
function Turns({ parts, sport }: { parts: readonly InfoPart[]; sport: string }) {
  const lines = parts.map(({ team, infos }) =>
    infos
      .flatMap((info) => info.lines.map((line) => ({ line, item: itemOf(info, team, sport).line(line) })))
      .map((said, i) => ({ ...said, team, first: i === 0 })),
  );
  const turns = Array.from({ length: Math.max(...lines.map((l) => l.length)) }, (_, i) => lines.flatMap((l) => l[i] ?? [])).flat();
  return turns.map(({ team, line, item, first }, i) => (
    <p key={i} data-check="fact" data-item={item}>
      <i aria-hidden style={{ background: team.color }} />
      {first ? <b>{team.school} </b> : <span className="sr-only">{team.school} </span>}
      <Note text={leadNote(line, null)} />
    </p>
  ));
}

/** A box of team info: one team's, or both teams' of the same kind, each under its own name. */
export function InfoParts({ parts, named, sport }: { parts: readonly InfoPart[]; named: boolean; sport: string }) {
  const short = parts.every(({ infos }) => infos.every(isLine));
  if (named && !short && parts.length > 1 && parts.every(({ infos }) => infos.every((info) => !info.pairs.length && !info.table)))
    return (
      <div className="yb-parts">
        <Turns parts={parts} sport={sport} />
      </div>
    );
  // The same columns for both (score by quarter): one table, one heading.
  const tables = parts.flatMap(({ infos }) => infos.flatMap((info) => (info.table && !info.pairs.length && !info.lines.length ? [info.table] : [])));
  if (named && parts.length > 1 && tables.length === parts.length && tables.every((t) => t.cols.join() === tables[0].cols.join())) {
    const names = tables.map((t) => new Set(t.rows.map((row) => row[0].toLowerCase())));
    const rows = tables.flatMap((t, i) =>
      t.rows.map((row) => [names.some((n, j) => j !== i && n.has(row[0].toLowerCase())) ? `${parts[i].team.school} ${row[0]}` : row[0], ...row.slice(1)]),
    );
    return (
      <div className="yb-parts">
        <InfoBody
          sport={sport}
          info={{ ...parts[0].infos[0], lines: [], pairs: [], table: { ...tables[0], rows } }}
          colors={tables.flatMap((t, i) => t.rows.map(() => parts[i].team.color))}
        />
      </div>
    );
  }
  return (
    <div className="yb-parts" data-side-by-side={named && !short && parts.length > 1 ? "" : undefined}>
      {parts.map(({ team, infos }) =>
        short && (named || infos.length > 1) ? (
          named ? (
            <p key={team.side} data-check="fact" data-item={infos.length === 1 ? itemOf(infos[0], team, sport).line(infos[0].lines[0]) : undefined}>
              <i aria-hidden style={{ background: team.color }} />
              <b>{team.school}</b>{" "}
              {infos.map((info, i) => (
                <Fragment key={info.key}>
                  {i ? " " : ""}
                  {infos.length > 1 && info.kind !== "coach" ? `${leadOf(info)}: ` : ""}
                  <Note text={info.lines[0].replace(/[.]$/, "")} />
                  {infos.length > 1 ? "." : ""}
                </Fragment>
              ))}
            </p>
          ) : (
            <Fragment key={team.side}>
              {infos.map((info) => (
                <p key={info.key} data-check="fact" data-item={itemOf(info, team, sport).line(info.lines[0])} data-words={info.lines[0]}>
                  <b>{leadOf(info)}</b> <Note text={info.lines[0]} />
                </p>
              ))}
            </Fragment>
          )
        ) : (
          <div key={team.side} className="yb-part">
            {named ? (
              <h4>
                <i aria-hidden style={{ background: team.color }} />
                {team.school}
              </h4>
            ) : null}
            {infos.map((info) => (
              <InfoBody key={info.key} info={info} team={team} sport={sport} />
            ))}
          </div>
        ),
      )}
    </div>
  );
}

/** "Coach Dan Prewitt, 6th year": a box's words on one line, after its heading. */
export const InfoLine = ({ info, team, sport }: { info: Info; team: LiveTeam; sport: string }) => (
  <span
    data-check="fact"
    // One of its words or numbers is an item voice knows. More than one is only clicked: saying one doesn't say them all.
    data-item={
      info.lines.length + info.pairs.length === 1 && !info.table
        ? info.lines.length
          ? itemOf(info, team, sport).line(info.lines[0])
          : itemOf(info, team, sport).pair(...info.pairs[0])
        : undefined
    }
    data-words={info.lines.length === 1 && !info.pairs.length ? info.lines[0] : undefined}
  >
    <b>{leadOf(info)}</b>{" "}
    {[
      ...(info.kind === "upcoming" ? [info.lines.join("; ")] : info.lines).map((line, i) => <Note key={i} text={line} />),
      ...info.pairs.map(([label, value]) => `${label} ${value}`),
    ].map((part, i) => (
      <Fragment key={i}>
        {i ? ". " : ""}
        {part}
      </Fragment>
    ))}
  </span>
);

const AT: Record<string, [number, number]> = {
  LF: [15, 19],
  CF: [50, 7],
  RF: [85, 19],
  SS: [30, 41],
  "2B": [70, 41],
  "3B": [14, 65],
  "1B": [86, 65],
  C: [50, 92],
  P: [50, 53],
  DH: [86, 92],
};

/** The diamond, with who starts where. */
export function Field({ spots, pitcher, team }: { spots: { spot: string; player: LivePlayer }[]; pitcher: LivePlayer | null; team: LiveTeam }) {
  const on = pitcher ? [...spots, { spot: "P", player: pitcher }] : spots;
  return (
    <>
      <svg viewBox="0 0 300 180" preserveAspectRatio="none" aria-hidden>
        <path d="M150 164 L238 100 L150 44 L62 100Z" />
      </svg>
      {on.map(({ spot, player }) =>
        AT[spot] ? (
          <button
            key={spot}
            type="button"
            data-opens={`${team.side}:${player.id}`}
            data-long={nameRoom(player.last) > 9 || undefined}
            style={{ ...vars({ "--x": AT[spot][0] }), left: `${AT[spot][0]}%`, top: `${AT[spot][1]}%` }}
          >
            <b>{player.jersey}</b> {player.last}
          </button>
        ) : null,
      )}
    </>
  );
}
