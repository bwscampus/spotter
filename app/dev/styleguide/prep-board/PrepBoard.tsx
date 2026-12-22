"use client";

import { Barlow_Condensed } from "next/font/google";
import { Fragment, type CSSProperties } from "react";
import { columnsFor, pack, type Row } from "./pack";
import type { Game, Info, Player, Section, Team } from "./teams";
import "./prep.css";

const barlow = Barlow_Condensed({ subsets: ["latin", "latin-ext"], weight: "800" });

export type View = "boxes" | "rows";
type Props = { open: string[]; onOpen: (id: string) => void; onClose: (id: string) => void };

export function PrepBoard({ game, view, done, onDone, ...tiles }: Props & { game: Game; view: View; done: number[]; onDone: (i: number) => void }) {
  return (
    <div className="pb" style={{ "--barlow": barlow.style.fontFamily } as CSSProperties}>
      <aside className="pb-rail">
        <h2 className="pb-band">Storylines</h2>
        <ul className="pb-stories">
          {game.stories.map((story, i) => (
            <li key={i}>
              <button type="button" onClick={() => onDone(i)} data-done={done.includes(i) || undefined}>
                <i aria-hidden style={{ background: story.side === "both" ? "#0e1116" : game[story.side].color }} />
                <span>
                  <b>{story.headline.replace(/\.?$/, ".")}</b> {story.support}
                </span>
              </button>
            </li>
          ))}
        </ul>
        <h2 className="pb-band">Matchup</h2>
        <table className="pb-matchup">
          <thead>
            <tr>
              <td />
              {[game.away, game.home].map((t) => (
                <th key={t.side} style={{ borderColor: t.color }}>
                  {t.school}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {game.matchup.map(([label, away, home]) => (
              <tr key={label}>
                <th>{label}</th>
                <td>{away}</td>
                <td>{home}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </aside>
      <TeamPanel team={game.away} view={view} {...tiles} />
      <TeamPanel team={game.home} view={view} {...tiles} />
    </div>
  );
}

function TeamPanel({ team, view, ...tiles }: Props & { team: Team; view: View }) {
  const linemen = team.linemen?.players.filter((p) => tiles.open.includes(p.id)) ?? [];
  // A two-way player opens with the stats from both jobs.
  const drawn = team.sections.flatMap((s) => s.players);
  const both = (p: Player) => ({ ...p, also: drawn.find((q) => q.person === p.person && q.id !== p.id) });
  const shown = team.sections.map((s) => ({ ...s, players: s.players.map(both) }));
  const sections = linemen.length ? [...shown, { ...team.linemen!, players: linemen }] : shown;
  return (
    <section className="pb-team" style={{ "--team": team.color } as CSSProperties} data-side={team.side}>
      <header>
        <h2>
          {team.school} {team.mascot}
        </h2>
        <b>{team.record}</b>
        <span>{team.league}</span>
        <p>{team.line}</p>
      </header>
      {view === "boxes" ? <Boxes sections={sections} info={team.info} {...tiles} /> : <Rows sections={sections} {...tiles} />}
    </section>
  );
}

const vars = (v: Record<string, number>) => v as unknown as CSSProperties;

function Boxes({ sections, info, open, onOpen, onClose }: Props & { sections: Section[]; info: Info[] }) {
  const cols = columnsFor(sections.filter((s) => s.key !== "line"));
  const rows: Row[] = pack(sections, cols, info);
  const isOpen = (c: Row["cells"][number]) => "player" in c && open.includes(c.player.id);
  const bands = rows.filter((r) => r.bands.length).length;
  const opened = rows.flatMap((r) => r.cells).filter(isOpen).length;
  const template: string[] = [];
  const drawn = rows.map((row, r) => {
    const at = () => template.length;
    const out: React.ReactNode[] = [];
    if (row.bands.length) {
      template.push("auto");
      for (const b of row.bands)
        out.push(
          <h3 key={b.section.key} className="pb-band" style={{ gridRow: at(), gridColumn: `${(b.from * 12) / cols + 1} / span ${(b.span * 12) / cols}` }}>
            {b.section.name}
          </h3>,
        );
    }
    for (const c of row.cells)
      if ("player" in c && isOpen(c)) {
        template.push("auto");
        out.push(<Opened key={c.player.id} player={c.player} style={{ gridRow: at(), gridColumn: "1 / -1" }} onClose={onClose} />);
      }
    // A gap's team info goes while everyone in its row is open: the open players need the room.
    const resting = row.cells.filter((c) => !isOpen(c));
    const rest = resting.some((c) => "player" in c) ? resting : [];
    const slots = rest.reduce((n, c) => n + ("info" in c ? c.span : 1), 0);
    if (slots) template.push("minmax(min-content, 1fr)");
    let from = 0;
    for (const c of rest) {
      const span = "info" in c ? c.span : 1;
      const [a, z] = [Math.round((from * 12) / slots), Math.round(((from + span) * 12) / slots)];
      from += span;
      const style = { gridRow: at(), gridColumn: `${a + 1} / ${z + 1}` };
      out.push(
        "info" in c ? (
          <InfoTile key={c.info.title} info={c.info} wide={c.span > 1} style={style} />
        ) : (
          <Box key={c.player.id} {...c} style={style} onOpen={onOpen} />
        ),
      );
    }
    return <Fragment key={r}>{out}</Fragment>;
  });
  return (
    <div className="pb-panel">
      <div
        className="pb-boxes"
        data-tight={rows.length > 5 || undefined}
        data-roomy={(cols === 4 && rows.length < 5) || undefined}
        style={{ ...vars({ "--cols": cols, "--rows": rows.length, "--bands": bands, "--opened": opened }), gridTemplateRows: template.join(" ") }}
      >
        {drawn}
      </div>
    </div>
  );
}

/** A story as the box's chip: without the player's own name, which the box already says. */
const chip = (p: Player) => {
  const text = p.stories[0]?.headline.replace(new RegExp(`^${p.last} (is |has |had )?`), "");
  return text && text[0].toUpperCase() + text.slice(1);
};
const First = ({ p }: { p: Player }) => [p.first, ...p.detail.split(" · ")].map((part) => <span key={part}>{part}</span>);
const named = (p: Player) => vars({ "--len": Math.max(5, p.last.length) });

function Box({ player: p, section, order, style, onOpen }: { player: Player; section: Section; order: number; style: CSSProperties; onOpen: Props["onOpen"] }) {
  return (
    <button
      type="button"
      className="pb-box"
      data-tile={p.id}
      data-first={section.first || undefined}
      style={{ ...style, ...named(p) }}
      onClick={() => onOpen(p.id)}
    >
      <span className="pb-top">
        {section.ordered ? <span className="pb-ord">{order}</span> : null}
        <span className="pb-no">{p.no}</span>
        <span className="pb-who">
          <span className="pb-first">
            <First p={p} />
          </span>
          <span className="pb-last">{p.last}</span>
        </span>
      </span>
      {p.say ? <em>{p.say}</em> : null}
      <span className="pb-stats" data-long={p.stats.join("").length > 12 || undefined}>
        {p.stats.map((v, i) => (
          <span key={p.labels[i]}>
            <b>{v}</b>
            <small>{p.labels[i]}</small>
          </span>
        ))}
      </span>
      {p.recent ? (
        <span className="pb-recent">
          {p.recent.label ? <b>{p.recent.label}</b> : null} {p.recent.text}
        </span>
      ) : null}
      {p.stories.length ? <span className="pb-chip">{chip(p)}</span> : null}
    </button>
  );
}

function InfoTile({ info, wide, style }: { info: Info; wide: boolean; style: CSSProperties }) {
  return (
    <div className="pb-info" data-wide={wide || undefined} style={style}>
      <h4>{info.title}</h4>
      <dl>
        {info.rows.map(([label, value]) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

function Rows({ sections, open, onOpen, onClose }: Props & { sections: Section[] }) {
  const all = sections.flatMap((s) => s.players);
  const opened = all.filter((p) => open.includes(p.id)).length;
  const compact = all.length - opened > 17 || sections.length > 5;
  const template = sections.flatMap((s) => ["auto", ...s.players.map((p) => (open.includes(p.id) ? "auto" : "minmax(min-content, 1fr)"))]);
  return (
    <div className="pb-panel">
      <div
        className="pb-rows"
        data-compact={compact || undefined}
        style={{ ...vars({ "--rows": all.length, "--bands": sections.length, "--opened": opened }), gridTemplateRows: template.join(" ") }}
      >
        {sections.map((s) => (
          <Fragment key={s.key}>
            <h3 className="pb-band pb-line">
              <span />
              <span>{s.name}</span>
              {s.labels.map((l) => (
                <span key={l}>{l}</span>
              ))}
              <span>{s.recent}</span>
            </h3>
            {s.players.map((p, i) =>
              open.includes(p.id) ? (
                <Opened key={p.id} player={p} onClose={onClose} />
              ) : (
                <button
                  key={p.id}
                  type="button"
                  className="pb-line pb-row"
                  data-tile={p.id}
                  data-first={s.first || undefined}
                  style={named(p)}
                  onClick={() => onOpen(p.id)}
                >
                  <span className="pb-no">
                    {s.ordered ? <small>{i + 1}</small> : null}
                    {p.no}
                  </span>
                  <span className="pb-who">
                    <span className="pb-last">{p.last}</span>
                    <span className="pb-first">
                      <First p={p} />
                    </span>
                    {p.say ? <em>{p.say}</em> : null}
                    {p.stories.length ? <span className="pb-chip">{chip(p)}</span> : null}
                  </span>
                  {p.stats.map((v, k) => (
                    <b key={k}>{v}</b>
                  ))}
                  <span className="pb-recent">{p.recent?.text}</span>
                </button>
              ),
            )}
          </Fragment>
        ))}
      </div>
    </div>
  );
}

function Opened({ player: p, style, onClose }: { player: Player; style?: CSSProperties; onClose: Props["onClose"] }) {
  return (
    <article className="pb-open" data-tile={p.id} data-open style={style}>
      <header>
        <span className="pb-no">{p.no}</span>
        <div>
          <p>
            {p.first} · {p.detail}
          </p>
          <h4>{p.last}</h4>
        </div>
        {p.say ? <em>{p.say}</em> : null}
        <button type="button" onClick={() => onClose(p.id)} aria-label={`Close ${p.last}`}>
          ×
        </button>
      </header>
      <div className="pb-body">
        {p.stories.length || p.notes.length ? (
          <div className="pb-notes">
            {p.stories.map((s) => (
              <p key={s.headline} className="pb-story">
                <b>» {s.headline}.</b> {s.support}
              </p>
            ))}
            {p.notes.map((n) => (
              <p key={n}>{n}</p>
            ))}
          </div>
        ) : null}
        {p.table.length ? (
          <div className="pb-tables">
            <Stats player={p} />
            {p.also ? <Stats player={p.also} /> : null}
          </div>
        ) : null}
      </div>
    </article>
  );
}

function Stats({ player: p }: { player: Player }) {
  return (
    <table>
      <thead>
        <tr>
          <td />
          {p.cols.map((c) => (
            <th key={c}>{c}</th>
          ))}
        </tr>
      </thead>
      <tbody>
        {p.table.map((r) => (
          <tr key={r.name}>
            <th>{r.name}</th>
            {p.cols.map((c, i) => (
              <td key={c}>{r.cells[i]}</td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}
